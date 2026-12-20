import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null) as { username?: string } | null;
  const username = body?.username?.trim();
  if (!username || username.length > 64) return NextResponse.json({ error: "Enter a Roblox username." }, { status: 400 });

  const response = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  });
  if (!response.ok) return NextResponse.json({ error: `Roblox username lookup failed (${response.status}).` }, { status: 502 });
  const result = await response.json() as { data?: Array<{ id?: number; name?: string; displayName?: string }> };
  const account = result.data?.[0];
  if (!account?.id || !account.name) return NextResponse.json({ error: "Roblox did not find that username." }, { status: 404 });
  return NextResponse.json({ userId: String(account.id), username: account.name, displayName: account.displayName || account.name });
}
