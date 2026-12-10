import { supabaseSecretKey } from "../_shared/supabase-keys.ts";
import { createWebhook, equalSecret, isId, type LeadEvent } from "./handler.ts";
import { fetchLead, LeadFailure } from "./graph.ts";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

async function rpc(name: string, body: unknown) {
  const key = supabaseSecretKey();
  const url = env("SUPABASE_URL");
  if (!key || !url) throw new Error("Database configuration unavailable");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Database operation failed");
  }
  const result = await response.text();
  return result ? JSON.parse(result) : null;
}

Deno.serve(async request => {
  if (env("META_LEADS_ENABLED") !== "true") return new Response("Integration disabled", { status: 503 });
  const secret = env("META_APP_SECRET");
  const token = env("META_VERIFY_TOKEN");
  const pageId = env("META_PAGE_ID");
  const formIds = new Set(env("META_ALLOWED_FORM_IDS").split(",").map(value => value.trim()).filter(isId));
  if (!secret || !token || !isId(pageId) || !formIds.size) return new Response("Integration unavailable", { status: 503 });

  if (new URL(request.url).pathname.endsWith("/process")) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const workerToken = env("META_LEAD_WORKER_TOKEN");
    if (!workerToken || !equalSecret(request.headers.get("Authorization") ?? "", `Bearer ${workerToken}`)) {
      return new Response(null, { status: 403 });
    }
    const version = env("META_GRAPH_API_VERSION");
    const pageToken = env("META_PAGE_ACCESS_TOKEN");
    if (!/^v\d+\.\d+$/.test(version) || !pageToken) return new Response(null, { status: 503 });
    try {
      const event = await rpc("awexen_meta_claim", {}) as (LeadEvent & { lease_id: string; field_mapping: Record<string, string> }) | null;
      if (!event) return new Response(null, { status: 204 });
      let lead = null;
      let failure: LeadFailure | null = null;
      try {
        if (event.page_id !== pageId || !formIds.has(event.form_id)) throw new LeadFailure("permissions", false);
        lead = await fetchLead(version, pageToken, event.lead_id, event.form_id, event.field_mapping);
      } catch (error) {
        failure = error instanceof LeadFailure ? error : new LeadFailure("unavailable", true);
      }
      await rpc("awexen_meta_finish", {
        event_id: event.lead_id, lease: event.lease_id, lead,
        error_code: failure?.code ?? null, retryable: failure?.retryable ?? false,
      });
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  }

  return createWebhook({
    secret, token, pageId, formIds,
    enqueue: async events => { await rpc("awexen_meta_enqueue", { events }); },
  })(request);
});
