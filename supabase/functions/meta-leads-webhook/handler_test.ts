import { createWebhook } from "./handler.ts";

const secret = "local-test";
const pageId = "1109924035547597";
const formId = "1631113988238356";
const body = '{"object":"page","entry":[{"id":1109924035547597,"changes":[{"field":"leadgen","value":{"page_id":"1109924035547597","form_id":1631113988238356,"leadgen_id":120247719247890139}}]}]}';
const url = "https://example.com/meta-leads-webhook";

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
}

async function signed(payload: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  return new Request(url, { method: "POST", body: payload, headers: { "X-Hub-Signature-256": "sha256=" + Array.from(mac, n => n.toString(16).padStart(2, "0")).join("") } });
}

Deno.test("verifies the subscribed challenge exactly", async () => {
  const handler = createWebhook({ secret, token: secret, pageId, formIds: new Set([formId]), enqueue: async () => {} });
  const query = "?hub.mode=subscribe&hub.challenge=0012&hub.verify_token=";
  equal((await handler(new Request(url + query + "wrong"))).status, 403);
  equal(await (await handler(new Request(url + query + secret))).text(), "0012");
});

Deno.test("rejects unsigned, tampered, oversized, and non-allowlisted deliveries", async () => {
  const handler = createWebhook({ secret, token: secret, pageId, formIds: new Set([formId]), enqueue: async () => { throw new Error("Unexpected enqueue"); } });
  equal((await handler(new Request(url, { method: "POST", body }))).status, 403);
  const valid = await signed(body);
  equal((await handler(new Request(url, { method: "POST", headers: valid.headers, body: body + " " }))).status, 403);
  equal((await handler(await signed(body.replace(formId, "99")))).status, 403);
  equal((await handler(await signed(body.replaceAll(pageId, "99")))).status, 403);
  equal((await handler(await signed(" ".repeat(262145)))).status, 413);
});

Deno.test("preserves numeric IDs and acknowledges only durable enqueue", async () => {
  let id = "";
  const handler = createWebhook({ secret, token: secret, pageId, formIds: new Set([formId]), enqueue: async events => { id = events[0].lead_id; } });
  equal((await handler(await signed(body))).status, 200);
  equal(id, "120247719247890139");
  const failed = createWebhook({ secret, token: secret, pageId, formIds: new Set([formId]), enqueue: async () => { throw new Error("Unavailable"); } });
  equal((await failed(await signed(body))).status, 503);
});
