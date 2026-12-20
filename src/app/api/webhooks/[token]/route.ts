import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type JsonRecord = Record<string, unknown>;
type NormalizedReport = {
  player: string;
  status: "online" | "offline" | "disconnected";
  gameName: string | null;
  serverId: string | null;
  errorMessage: string | null;
  level: number;
  playerStatus: string | null;
  runtimeSeconds: number;
  sessionFarmed: number;
  perHour: number;
  sinceLastReport: number;
  allTimeFarmed: number;
};

function cleanText(value: unknown): string {
  return String(value ?? "").trim().replace(/^`+|`+$/g, "").slice(0, 500);
}

function fieldKey(value: unknown): string {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function readNumber(value: unknown): number {
  const cleaned = cleanText(value).replace(/,/g, "").replace(/[+~]/g, "");
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  return match ? Math.max(0, Number(match[0])) : 0;
}

function readRuntime(value: unknown): number {
  const text = cleanText(value).toLowerCase();
  if (/^\d+$/.test(text)) return Math.max(0, Number(text));
  const clock = text.match(/^(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?$/);
  if (clock && (clock[1] || clock[2] || clock[3])) {
    return Number(clock[1] || 0) * 3600 + Number(clock[2] || 0) * 60 + Number(clock[3] || 0);
  }
  const colon = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (colon) return Number(colon[1] || 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  return 0;
}

function parseReport(body: JsonRecord): NormalizedReport | null {
  const embeds = Array.isArray(body.embeds) ? body.embeds.filter((item): item is JsonRecord => Boolean(item) && typeof item === "object") : [];
  const embed = embeds[0];
  const fields = Array.isArray(embed?.fields) ? embed.fields.filter((item): item is JsonRecord => Boolean(item) && typeof item === "object") : [];
  const fieldMap = new Map(fields.map((field) => [fieldKey(field.name), cleanText(field.value)]));
  const take = (...keys: string[]) => {
    for (const key of keys) {
      const found = fieldMap.get(fieldKey(key));
      if (found) return found;
    }
    return "";
  };

  const content = cleanText(body.content);
  const description = cleanText(embed?.description) || content;
  const title = cleanText(embed?.title) || cleanText(body.title);
  const text = [title, description, content].join(" ");
  const parsedPlayer = text.match(/(?:\*\*)?\bPlayer\b(?:\*\*)?\s*[:：]?\s*(?:\*\*)?`?([\w.-]{1,64})`?/i)?.[1] || "";
  const parsedServer = text.match(/(?:\*\*)?\bServer\b(?:\*\*)?\s*[:：]?\s*(?:\*\*)?`?([\w-]{1,120})`?/i)?.[1] || "";
  const player = cleanText(body.player || body.username || take("player", "username") || parsedPlayer);
  if (!player) return null;

  const explicitStatus = cleanText(body.connectionStatus || body.status).toLowerCase();
  const status: NormalizedReport["status"] = explicitStatus === "offline" || explicitStatus === "disconnected"
    ? explicitStatus
    : /\bdisconnected\b/i.test(text) ? "disconnected"
      : /\boffline\b/i.test(text) ? "offline" : "online";
  const runtimeText = body.runtime ?? take("runtime") ?? "";
  const errorText = cleanText(body.error || body.reason || take("reason", "error"));
  const gameName = cleanText(body.game || body.gameName || title.split(" | ")[0]) || null;

  return {
    player,
    status,
    gameName,
    serverId: cleanText(body.server || body.serverId || take("server") || parsedServer) || null,
    errorMessage: status === "disconnected" ? (errorText || description || "Disconnected") : errorText || null,
    level: Math.floor(readNumber(body.level ?? take("level"))),
    playerStatus: cleanText(body.playerStatus || take("status") || (explicitStatus !== "online" && explicitStatus !== "offline" && explicitStatus !== "disconnected" ? body.status : "")) || null,
    runtimeSeconds: Math.floor(readRuntime(body.runtimeSeconds ?? runtimeText)),
    sessionFarmed: readNumber(body.sessionFarmed ?? take("session")),
    perHour: readNumber(body.perHour ?? take("perhour")),
    sinceLastReport: readNumber(body.sinceLastReport ?? take("sincelastreport")),
    allTimeFarmed: readNumber(body.allTimeFarmed ?? take("alltimefarmed")),
  };
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 32 || token.length > 128) return NextResponse.json({ error: "Invalid webhook token." }, { status: 404 });
  const raw = await request.text();
  if (raw.length > 16_384) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  let body: JsonRecord;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected a JSON object.");
    body = parsed as JsonRecord;
  } catch {
    return NextResponse.json({ error: "Expected a JSON report or Discord embed." }, { status: 400 });
  }
  const report = parseReport(body);
  if (!report) return NextResponse.json({ error: "Report is missing a player name." }, { status: 400 });

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const admin = createSupabaseAdminClient();
  const { data: endpoint } = await admin.from("webhook_endpoints")
    .select("id,user_id,account_id,enabled")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (!endpoint || !endpoint.enabled) return NextResponse.json({ error: "Webhook not found." }, { status: 404 });

  let accountId = endpoint.account_id as string | null;
  if (accountId) {
    const { data: account } = await admin.from("tracked_accounts")
      .select("id,username")
      .eq("id", accountId)
      .eq("user_id", endpoint.user_id)
      .maybeSingle();
    if (!account) return NextResponse.json({ error: "Webhook account was not found." }, { status: 404 });
    if (report.player.toLowerCase() !== account.username.toLowerCase()) {
      return NextResponse.json({ error: `This webhook is set for ${account.username}, but the report says ${report.player}.` }, { status: 422 });
    }
  } else {
    const { data: accounts, error } = await admin.from("tracked_accounts")
      .select("id,username")
      .eq("user_id", endpoint.user_id);
    if (error) return NextResponse.json({ error: "Could not look up tracked accounts." }, { status: 500 });
    const account = accounts?.find((item) => item.username.toLowerCase() === report.player.toLowerCase());
    if (!account) return NextResponse.json({ error: `No tracked account matches player ${report.player}.` }, { status: 404 });
    accountId = account.id;
  }

  const { error } = await admin.from("account_reports").insert({
    user_id: endpoint.user_id,
    account_id: accountId,
    status: report.status,
    game_name: report.gameName,
    server_id: report.serverId,
    error_message: report.errorMessage,
    level: report.level,
    player_status: report.playerStatus,
    runtime_seconds: report.runtimeSeconds,
    session_farmed: report.sessionFarmed,
    per_hour: report.perHour,
    since_last_report: report.sinceLastReport,
    all_time_farmed: report.allTimeFarmed,
  });
  if (error) return NextResponse.json({ error: "Could not save report." }, { status: 500 });
  return NextResponse.json({ received: true, player: report.player }, { status: 202 });
}
