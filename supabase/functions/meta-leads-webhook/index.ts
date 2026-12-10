import { supabasePublishableKey, supabaseSecretKey } from "../_shared/supabase-keys.ts";
import { jsonResponse } from "../_shared/http.ts";
import { createWebhook, equalSecret, isId, type LeadEvent } from "./handler.ts";
import { fetchLead, LeadFailure } from "./graph.ts";
import { fetchSyncPage, type SyncJob } from "./sync.ts";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

async function rpc(name: string, body: unknown, authorization?: string) {
  const key = authorization ? supabasePublishableKey() : supabaseSecretKey();
  const url = env("SUPABASE_URL");
  if (!key || !url) throw new Error("Database configuration unavailable");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(authorization ? { Authorization: authorization } : key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
    },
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
  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/health")) {
    if (request.method === "OPTIONS") return jsonResponse(request, null, 204);
    if (request.method !== "GET") return jsonResponse(request, null, 405);
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return jsonResponse(request, null, 403);
    try {
      await rpc("awexen_meta_operations_state", {}, authorization);
      const present = (...names: string[]) => names.every(name => Boolean(env(name)));
      return jsonResponse(request, {
        lead_intake_enabled: env("META_LEADS_ENABLED") === "true",
        signing_configured: present("META_APP_SECRET", "META_VERIFY_TOKEN", "META_PAGE_ID", "META_ALLOWED_FORM_IDS"),
        retrieval_configured: present("META_PAGE_ACCESS_TOKEN", "META_GRAPH_API_VERSION", "META_LEAD_WORKER_TOKEN"),
        insights_configured: present("META_AD_ACCOUNT_ID", "META_ADS_READ_ACCESS_TOKEN", "META_GRAPH_API_VERSION"),
        website_capi_configured: present("META_PIXEL_ID", "META_CAPI_ACCESS_TOKEN", "META_CAPI_WORKER_TOKEN", "META_GRAPH_API_VERSION"),
        crm_capi_configured: present("META_CRM_DATASET_ID", "META_CRM_CAPI_ACCESS_TOKEN", "META_CAPI_WORKER_TOKEN", "META_GRAPH_API_VERSION"),
      });
    } catch {
      return jsonResponse(request, null, 403);
    }
  }

  if (pathname.endsWith("/sync")) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const workerToken = env("META_LEAD_WORKER_TOKEN");
    if (!workerToken || !equalSecret(request.headers.get("Authorization") ?? "", `Bearer ${workerToken}`)) {
      return new Response(null, { status: 403 });
    }
    try {
      const job = await rpc("awexen_meta_sync_claim", {}) as SyncJob | null;
      if (!job) return new Response(null, { status: 204 });
      let rows: Record<string, string | null>[] = [];
      let cursor: string | null = null;
      let failure: LeadFailure | null = null;
      try {
        const pageId = env("META_PAGE_ID");
        const forms = env("META_ALLOWED_FORM_IDS").split(",").map(value => value.trim());
        const allowed = job.kind === "leads" ? env("META_LEADS_ENABLED") === "true" && forms.includes(job.target)
          : job.kind === "insights" ? job.target === env("META_AD_ACCOUNT_ID") : job.target === pageId;
        if (!allowed) throw new LeadFailure("permissions", false);
        ({ rows, cursor } = await fetchSyncPage(job, {
          version: env("META_GRAPH_API_VERSION"), pageId,
          token: env(job.kind === "insights" ? "META_ADS_READ_ACCESS_TOKEN" : "META_PAGE_ACCESS_TOKEN"),
        }));
      } catch (error) {
        failure = error instanceof LeadFailure ? error : new LeadFailure("unavailable", true);
      }
      await rpc("awexen_meta_sync_finish", {
        job_id: job.id, fence: job.lease_id, next_cursor: cursor, records: rows,
        error_code: failure?.code ?? null, retryable: failure?.retryable ?? false,
      });
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  }

  if (env("META_LEADS_ENABLED") !== "true") return new Response("Integration disabled", { status: 503 });
  const secret = env("META_APP_SECRET");
  const token = env("META_VERIFY_TOKEN");
  const pageId = env("META_PAGE_ID");
  const formIds = new Set(env("META_ALLOWED_FORM_IDS").split(",").map(value => value.trim()).filter(isId));
  if (!secret || !token || !isId(pageId) || !formIds.size) return new Response("Integration unavailable", { status: 503 });

  if (pathname.endsWith("/process")) {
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
