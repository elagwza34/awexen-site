export type Stream = "website" | "crm";
export type Failure = "rate_limit" | "credentials" | "permissions" | "unavailable" | "invalid_event" | "expired";
export type Job = {
  id: string;
  lease_id: string;
  event_id: string;
  event_name: string;
  event_time: string;
  stream: Stream;
  source_url: string | null;
  user_data: Record<string, unknown>;
};

const registry = {
  website: new Set(["Lead"]),
  crm: new Set(["InitialLead", "QualifiedLead", "ConvertedLead"]),
};
const sourceUrls = new Set(["https://awexen.com/contact", "https://awexen.com/quote"]);
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
const cookiePatterns = {
  fbp: /^fb\.\d{1,2}\.\d{13}\.\d{1,20}$/,
  fbc: /^fb\.\d{1,2}\.\d{13}\.[A-Za-z0-9_-]{1,200}$/,
};

export class DeliveryError extends Error {
  constructor(public code: Failure, public retryable = false) { super(code); }
}

export function buildEvent(job: Job, now = Date.now()) {
  const time = Date.parse(job.event_time);
  if (!Number.isFinite(time) || time > now + 60_000) throw new DeliveryError("invalid_event");
  const maxAge = (job.stream === "website" ? 2 : 7) * 86_400_000;
  if (time <= now - maxAge) throw new DeliveryError("expired");
  if (!registry[job.stream]?.has(job.event_name)) throw new DeliveryError("invalid_event");

  const common = { event_name: job.event_name, event_id: job.event_id, event_time: Math.floor(time / 1000) };
  if (job.stream === "crm") {
    const leadId = job.user_data.lead_id;
    if (typeof leadId !== "string" || !/^\d{1,30}$/.test(leadId) || job.event_id !== `crm:${leadId}:${job.event_name}`) {
      throw new DeliveryError("invalid_event");
    }
    return {
      ...common,
      action_source: "system_generated",
      user_data: { lead_id: leadId },
      custom_data: { event_source: "crm", lead_event_source: "AWEXEN" },
    };
  }

  const agent = job.user_data.client_user_agent;
  if (!uuid.test(job.event_id) || !job.source_url || !sourceUrls.has(job.source_url) ||
    typeof agent !== "string" || !agent || agent.length > 512) throw new DeliveryError("invalid_event");
  const data: Record<string, unknown> = {};
  for (const key of ["em", "ph"]) {
    const value = job.user_data[key];
    if (Array.isArray(value) && value.length === 1 && typeof value[0] === "string" && /^[0-9a-f]{64}$/.test(value[0])) {
      data[key] = value;
    }
  }
  if (!data.em && !data.ph) throw new DeliveryError("invalid_event");
  data.client_user_agent = agent;
  for (const [key, pattern] of Object.entries(cookiePatterns)) {
    const value = job.user_data[key];
    if (typeof value === "string" && pattern.test(value)) data[key] = value;
  }
  return { ...common, action_source: "website", event_source_url: job.source_url, user_data: data };
}

export async function sendEvent(
  job: Job,
  config: { dataset: string; token: string; version: string; testCode?: string },
  post = fetch,
  now = Date.now(),
) {
  if (!/^v\d+\.\d+$/.test(config.version) || !/^\d{1,30}$/.test(config.dataset) || !config.token) {
    throw new DeliveryError("credentials");
  }
  const body = JSON.stringify({
    data: [buildEvent(job, now)],
    ...(config.testCode ? { test_event_code: config.testCode } : {}),
  });
  // Meta specifies a JSON number. Preserve the validated digits above JS's safe integer range.
  const wireBody = job.stream === "crm" ? body.replace(/("lead_id":)"([0-9]{1,30})"/, "$1$2") : body;
  let response: Response;
  try {
    response = await post(`https://graph.facebook.com/${config.version}/${config.dataset}/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: wireBody,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new DeliveryError("unavailable", true);
  }
  const result = await response.json().catch(() => null) as { error?: { code?: number; is_transient?: boolean }; events_received?: number } | null;
  const code = result?.error?.code;
  if (response.status === 429 || [4, 17, 32, 613, 80004].includes(code ?? 0)) throw new DeliveryError("rate_limit", true);
  if (code === 190 || code === 102 || response.status === 401) throw new DeliveryError("credentials");
  if (code === 10 || code === 200 || response.status === 403) throw new DeliveryError("permissions");
  if (response.status >= 500 || result?.error?.is_transient) throw new DeliveryError("unavailable", true);
  if (!response.ok || result?.error || result?.events_received !== 1) throw new DeliveryError("invalid_event");
}
