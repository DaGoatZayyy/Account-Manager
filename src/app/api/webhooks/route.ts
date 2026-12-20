import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { data, error } = await supabase.from("webhook_endpoints")
    .select("id,name,account_id,enabled,created_at,tracked_accounts(username)")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load webhooks." }, { status: 500 });
  return NextResponse.json({ webhooks: data || [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json().catch(() => null) as { name?: string; accountId?: string | null } | null;
  if (!body?.name?.trim()) return NextResponse.json({ error: "Webhook name is required." }, { status: 400 });
  if (body.accountId) {
    const { data: account } = await supabase.from("tracked_accounts").select("id").eq("id", body.accountId).maybeSingle();
    if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("webhook_endpoints").insert({ user_id: user.id, account_id: body.accountId || null, name: body.name.trim(), token_hash: tokenHash });
  if (error) return NextResponse.json({ error: "Could not create webhook." }, { status: 500 });
  return NextResponse.json({ token, url: new URL(`/api/webhooks/${token}`, request.url).toString() }, { status: 201 });
}

export async function DELETE(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Webhook ID is required." }, { status: 400 });
  const { data, error } = await supabase.from("webhook_endpoints").delete().eq("id", id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Could not delete webhook." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Webhook not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
