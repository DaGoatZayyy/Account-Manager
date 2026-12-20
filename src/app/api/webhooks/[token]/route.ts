import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 32 || token.length > 128) return NextResponse.json({ error: "Invalid webhook token." }, { status: 404 });
  const raw = await request.text();
  if (raw.length > 16_384) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw) as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const admin = createSupabaseAdminClient();
  const { data: endpoint } = await admin.from("webhook_endpoints").select("id,user_id,account_id,enabled").eq("token_hash", tokenHash).maybeSingle();
  if (!endpoint || !endpoint.enabled) return NextResponse.json({ error: "Webhook not found." }, { status: 404 });
  const status = payload.status === "disconnected" ? "disconnected" : payload.status === "offline" ? "offline" : "online";
  const toNumber = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const report = {
    user_id: endpoint.user_id,
    account_id: endpoint.account_id,
    status,
    game_name: typeof payload.game === "string" ? payload.game.slice(0, 120) : null,
    server_id: typeof payload.server === "string" ? payload.server.slice(0, 120) : null,
    error_message: typeof payload.error === "string" ? payload.error.slice(0, 500) : null,
    level: Math.floor(toNumber(payload.level)),
    player_status: typeof payload.playerStatus === "string" ? payload.playerStatus.slice(0, 80) : null,
    runtime_seconds: Math.floor(toNumber(payload.runtimeSeconds)),
    session_farmed: toNumber(payload.sessionFarmed),
    per_hour: toNumber(payload.perHour),
    since_last_report: toNumber(payload.sinceLastReport),
    all_time_farmed: toNumber(payload.allTimeFarmed),
    received_at: new Date().toISOString(),
  };
  const { error } = await admin.from("account_reports").insert(report);
  if (error) return NextResponse.json({ error: "Could not save report." }, { status: 500 });
  return NextResponse.json({ received: true }, { status: 202 });
}
