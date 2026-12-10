import { supabaseSecretKey } from "../_shared/supabase-keys.ts";
import { timingSafeEqual } from "node:crypto";
import { DeliveryError, sendEvent, type Job } from "./capi.ts";

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";
const encoder = new TextEncoder();

async function rpc(name: string, body: unknown) {
  const key = supabaseSecretKey();
  const url = env("SUPABASE_URL");
  if (!url || !key) throw new Error("Database configuration unavailable");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Database operation failed");
  }
  const result = await response.text();
  return result ? JSON.parse(result) : null;
}

Deno.serve(async request => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const expected = env("META_CAPI_WORKER_TOKEN");
  const provided = encoder.encode(request.headers.get("Authorization") ?? "");
  const reference = encoder.encode(`Bearer ${expected}`);
  if (!expected || provided.length !== reference.length || !timingSafeEqual(provided, reference)) {
    return new Response(null, { status: 403 });
  }

  const route = new URL(request.url).pathname.split("/").at(-1);
  if (route !== "website" && route !== "crm") return new Response(null, { status: 404 });
  const version = env("META_GRAPH_API_VERSION");
  const dataset = route === "crm" ? env("META_CRM_DATASET_ID") : env("META_PIXEL_ID");
  const token = route === "crm" ? env("META_CRM_CAPI_ACCESS_TOKEN") : env("META_CAPI_ACCESS_TOKEN");
  const testCode = route === "crm" ? env("META_CRM_TEST_EVENT_CODE") : env("META_CAPI_TEST_EVENT_CODE");
  if (!/^v\d+\.\d+$/.test(version) || !/^\d{1,30}$/.test(dataset) || !token ||
    (route === "website" && dataset !== "1493202736107478")) {
    try {
      await rpc("awexen_meta_capi_health", { stream_name: route, state: "credentials" });
    } catch { /* The scheduler still receives a non-success status. */ }
    return new Response(null, { status: 503 });
  }

  try {
    const job = await rpc("awexen_meta_capi_claim", { stream_name: route }) as Job | null;
    if (!job) {
      await rpc("awexen_meta_capi_health", { stream_name: route, state: "configured" });
      return new Response(null, { status: 204 });
    }
    let failure: DeliveryError | null = null;
    try {
      // Recheck eligibility after claiming, immediately before sending.
      if (!await rpc("awexen_meta_capi_authorize", { job_id: job.id, fence: job.lease_id })) {
        return new Response(null, { status: 204 });
      }
      await sendEvent(job, { version, dataset, token, testCode });
    } catch (error) {
      failure = error instanceof DeliveryError ? error : new DeliveryError("unavailable", true);
    }
    await rpc("awexen_meta_capi_finish", {
      job_id: job.id,
      fence: job.lease_id,
      error_code: failure?.code ?? null,
      retryable: failure?.retryable ?? false,
    });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
});
