import Anthropic from "@anthropic-ai/sdk";
import { replySchema } from "@/lib/agent";
import { brief } from "@/lib/brief";
import { AI } from "@/lib/features";
import { preset, sanitize, specById } from "@/specs";
import type { Values } from "@/specs/types";

const MODEL = "claude-opus-5-5";
const offline = (why: string, status = 200) => Response.json({ offline: true, why }, { status });

/* A public demo with a real key behind it needs a lid. One process, so treat it as a courtesy limit. */
const WINDOW = 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMIT;
}

interface Turn { who: "you" | "agent"; text: string }

export async function POST(request: Request) {
  // The public web build has no assistant, so nothing here should spend a key.
  if (!AI) return offline("off", 404);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (tooMany(ip)) return offline("busy", 429);

  let body: { id?: unknown; message?: unknown; values?: unknown; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return offline("bad request", 400);
  }
  const spec = typeof body.id === "string" ? specById(body.id) : undefined;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
  if (!spec || !message) return offline("bad request", 400);

  const values: Values = preset(spec, "tuned");
  for (const [k, raw] of Object.entries((body.values ?? {}) as Values)) {
    const v = sanitize(spec, k, raw);
    if (v !== undefined) values[k] = v;
  }

  const history = (Array.isArray(body.history) ? (body.history as Turn[]) : [])
    .filter((m) => m && (m.who === "you" || m.who === "agent") && typeof m.text === "string" && m.text)
    .slice(-8);
  while (history.length && history[0].who !== "you") history.shift();

  try {
    const client = new Anthropic({ timeout: 12_000, maxRetries: 0 });
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 3000,
      system: [{ type: "text", text: brief(spec), cache_control: { type: "ephemeral" } }],
      output_config: { effort: "low", format: { type: "json_schema", schema: replySchema(spec) } },
      messages: [
        ...history.map((m) => ({ role: m.who === "you" ? ("user" as const) : ("assistant" as const), content: m.text.slice(0, 600) })),
        { role: "user" as const, content: `Current values: ${JSON.stringify(values)}\n\n${message}` },
      ],
    });
    if (res.stop_reason !== "end_turn") return offline(res.stop_reason ?? "stopped");
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const out = JSON.parse(text) as { reply: string; changes: { key: string; value: string; reason: string }[] };
    const changes = out.changes.flatMap((c) => {
      const value = sanitize(spec, c.key, c.value);
      return value === undefined || value === values[c.key] ? [] : [{ key: c.key, value, reason: c.reason }];
    });
    return Response.json({ reply: out.reply, changes });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return offline("no key");
    if (e instanceof Anthropic.APIError) console.error("agent:", e.status, e.message);
    return offline("unavailable");
  }
}
