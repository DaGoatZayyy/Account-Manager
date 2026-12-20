import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function robloxJson(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...(init?.headers || {}) },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Roblox returned ${response.status}`);
  return response.json();
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { data: rows, error } = await supabase.from("tracked_accounts")
    .select("id,roblox_user_id")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load tracked accounts." }, { status: 500 });
  const accounts = (rows || []).filter((row) => /^\d{1,24}$/.test(row.roblox_user_id));
  if (!accounts.length) return NextResponse.json({ accounts: {} });

  const ids = accounts.map((account) => account.roblox_user_id);
  const thumbUrl = new URL("https://thumbnails.roblox.com/v1/users/avatar-headshot");
  thumbUrl.searchParams.set("userIds", ids.join(","));
  thumbUrl.searchParams.set("size", "150x150");
  thumbUrl.searchParams.set("format", "Png");
  thumbUrl.searchParams.set("isCircular", "false");

  const [thumbResult, ...profileResults] = await Promise.allSettled([
    robloxJson(thumbUrl.toString()),
    ...accounts.map(async (account) => {
      const id = account.roblox_user_id;
      const [profile, friends, followers] = await Promise.allSettled([
        robloxJson(`https://users.roblox.com/v1/users/${id}`),
        robloxJson(`https://friends.roblox.com/v1/users/${id}/friends/count`),
        robloxJson(`https://friends.roblox.com/v1/users/${id}/followers/count`),
      ]);
      return {
        profile: profile.status === "fulfilled" ? profile.value : null,
        friendsCount: friends.status === "fulfilled" ? friends.value?.count ?? null : null,
        followersCount: followers.status === "fulfilled" ? followers.value?.count ?? null : null,
        available: profile.status === "fulfilled",
      };
    }),
  ]);
  const thumbnails = thumbResult.status === "fulfilled" && Array.isArray(thumbResult.value?.data)
    ? thumbResult.value.data as Array<{ targetId: number; imageUrl?: string; state?: string }>
    : [];
  const thumbnailById = new Map(thumbnails.map((thumb) => [String(thumb.targetId), thumb.imageUrl || null]));

  const output: Record<string, unknown> = {};
  accounts.forEach((account, index) => {
    const result = profileResults[index];
    const data = result?.status === "fulfilled" ? result.value : null;
    const profile = data?.profile;
    output[account.id] = {
      robloxUserId: account.roblox_user_id,
      displayName: typeof profile?.displayName === "string" ? profile.displayName : null,
      description: typeof profile?.description === "string" ? profile.description : null,
      createdAt: typeof profile?.created === "string" ? profile.created : null,
      isBanned: typeof profile?.isBanned === "boolean" ? profile.isBanned : null,
      friendsCount: typeof data?.friendsCount === "number" ? data.friendsCount : null,
      followersCount: typeof data?.followersCount === "number" ? data.followersCount : null,
      avatarUrl: thumbnailById.get(account.roblox_user_id) || null,
      apiAvailable: data?.available === true,
      avatarAvailable: thumbResult.status === "fulfilled",
    };
  });
  return NextResponse.json({ accounts: output, fetchedAt: new Date().toISOString() });
}
