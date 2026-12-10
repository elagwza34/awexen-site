import { isId, parseMetaJson } from "./handler.ts";

export type FailureCode = "rate_limit" | "credentials" | "permissions" | "unavailable" | "invalid_lead" | "mapping" | "database" | "account_timezone";

export class LeadFailure extends Error {
  constructor(public code: FailureCode, public retryable: boolean) { super(code); }
}

export async function fetchLead(version: string, token: string, id: string, form: string, mapping: Record<string, string>, get = fetch) {
  if (!/^v\d+\.\d+$/.test(version) || !token || !isId(id)) throw new LeadFailure("credentials", false);
  const url = new URL(`https://graph.facebook.com/${version}/${id}`);
  url.searchParams.set("fields", "id,form_id,created_time,ad_id,adset_id,campaign_id,field_data");
  let graph: Record<string, unknown>;
  let response: Response;
  try {
    response = await get(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(9000), redirect: "error" });
    graph = parseMetaJson(await response.text()) as typeof graph;
    if (!graph || typeof graph !== "object") throw new TypeError();
  } catch {
    throw new LeadFailure("unavailable", true);
  }
  if (!response.ok || graph.error) {
    const error = graph.error as { code?: number; is_transient?: boolean } | undefined;
    const code = error?.code;
    if (response.status === 429 || [4, 17, 32, 613, 80004].includes(code ?? 0)) throw new LeadFailure("rate_limit", true);
    if (code === 190 || code === 102 || response.status === 401) throw new LeadFailure("credentials", false);
    if (code === 10 || code === 200 || response.status === 403) throw new LeadFailure("permissions", false);
    if (response.status >= 500 || error?.is_transient) throw new LeadFailure("unavailable", true);
    throw new LeadFailure("invalid_lead", false);
  }
  const created = typeof graph.created_time === "string" ? Date.parse(graph.created_time) : NaN;
  if (graph.id !== id || graph.form_id !== form || !Number.isFinite(created) || !Array.isArray(graph.field_data)) {
    throw new LeadFailure("invalid_lead", false);
  }
  const fields = new Map<string, string>();
  for (const item of graph.field_data) {
    if (item && typeof item.name === "string" && Array.isArray(item.values) && typeof item.values[0] === "string") {
      fields.set(item.name, item.values[0].trim().slice(0, 512));
    }
  }
  const field = (name: string) => fields.get(mapping[name]) || null;
  const name = field("name");
  if (!name) throw new LeadFailure("mapping", false);
  const website = field("website");
  return {
    name, email: field("email"), phone: field("phone"), company: field("company"),
    website: website && /^https?:\/\//i.test(website) ? website : null,
    qualification: {
      business_status: field("business_status"), monthly_orders: field("monthly_orders"),
      budget: field("budget"), timeline: field("timeline"), category: field("category"),
    },
    submitted_at: new Date(created).toISOString(),
    ad_id: isId(graph.ad_id) ? graph.ad_id : null,
    adset_id: isId(graph.adset_id) ? graph.adset_id : null,
    campaign_id: isId(graph.campaign_id) ? graph.campaign_id : null,
  };
}
