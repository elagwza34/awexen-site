import { timingSafeEqual } from "node:crypto";

const encoder = new TextEncoder();
const maxBody = 256 * 1024;
export const isId = (value: unknown): value is string => typeof value === "string" && /^\d{1,30}$/.test(value);

export interface LeadEvent {
  lead_id: string;
  page_id: string;
  form_id: string;
  ad_id: string | null;
}

export function equalSecret(provided: string, expected: string) {
  const left = encoder.encode(provided);
  const right = encoder.encode(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function parseMetaJson(raw: string): unknown {
  // V8 exposes the source lexeme even when the parsed number lost precision.
  return JSON.parse(raw, (key, value, context?: { source?: string }) => {
    if (typeof value !== "number" || (key !== "id" && !key.endsWith("_id"))) return value;
    return context?.source ?? (Number.isSafeInteger(value) ? String(value) : null);
  });
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError();
  return value as Record<string, unknown>;
}

async function limitedBody(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const buffer = new Uint8Array(maxBody);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, size);
      if (size + value.length > maxBody) {
        void reader.cancel().catch(() => {});
        return null;
      }
      buffer.set(value, size);
      size += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

export function createWebhook(config: {
  secret: string;
  token: string;
  pageId: string;
  formIds: ReadonlySet<string>;
  enqueue: (events: LeadEvent[]) => Promise<void>;
}) {
  return async (request: Request): Promise<Response> => {
    const answer = (status: number, message: string) =>
      new Response(message, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      const challenge = params.get("hub.challenge");
      return challenge && params.get("hub.mode") === "subscribe" &&
          equalSecret(params.get("hub.verify_token") ?? "", config.token)
        ? answer(200, challenge) : answer(403, "Forbidden");
    }
    if (request.method !== "POST") return answer(405, "Method not allowed");
    const signature = request.headers.get("X-Hub-Signature-256") ?? "";
    if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return answer(403, "Forbidden");
    let body;
    try { body = await limitedBody(request); } catch { return answer(400, "Invalid body"); }
    if (!body) return answer(413, "Payload too large");
    const key = await crypto.subtle.importKey("raw", encoder.encode(config.secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const mac = Uint8Array.from(signature.slice(7).match(/../g)!, hex => parseInt(hex, 16));
    if (!await crypto.subtle.verify("HMAC", key, mac, body)) return answer(403, "Forbidden");

    const events = new Map<string, LeadEvent>();
    try {
      const payload = record(parseMetaJson(new TextDecoder("utf-8", { fatal: true }).decode(body)));
      if (payload.object !== "page" || !Array.isArray(payload.entry) || !payload.entry.length) throw new TypeError();
      for (const rawEntry of payload.entry) {
        const entry = record(rawEntry);
        if (entry.id !== config.pageId) return answer(403, "Page not allowed");
        if (!Array.isArray(entry.changes)) throw new TypeError();
        for (const rawChange of entry.changes) {
          const change = record(rawChange);
          if (change.field !== "leadgen") continue;
          const { page_id, form_id, leadgen_id, ad_id } = record(change.value);
          if (page_id !== config.pageId || !isId(form_id) || !config.formIds.has(form_id)) return answer(403, "Page or form not allowed");
          if (!isId(leadgen_id)) throw new TypeError();
          events.set(leadgen_id, { page_id, form_id, lead_id: leadgen_id, ad_id: isId(ad_id) ? ad_id : null });
          if (events.size > 250) return answer(413, "Too many leads");
        }
      }
    } catch {
      return answer(400, "Invalid payload");
    }
    try {
      if (events.size) await config.enqueue([...events.values()]);
      return answer(200, "OK");
    } catch {
      return answer(503, "Queue unavailable");
    }
  };
}
