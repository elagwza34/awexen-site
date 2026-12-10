import { isId, parseMetaJson } from "./handler.ts";
import { LeadFailure } from "./graph.ts";

export interface SyncJob {
  id: string;
  lease_id: string;
  kind: "leads" | "insights" | "connection";
  target: string;
  date_from: string;
  date_to: string;
  cursor: string | null;
  batches: number;
}

const day = /^\d{4}-\d{2}-\d{2}$/;
const cursorPattern = /^[\w+/=-]{1,2048}$/;

function graphFailure(status: number, error?: { code?: number; is_transient?: boolean }) {
  const code = error?.code ?? 0;
  if (status === 429 || [4, 17, 32, 613, 80004].includes(code)) return new LeadFailure("rate_limit", true);
  if (status === 401 || [102, 190].includes(code)) return new LeadFailure("credentials", false);
  if (status === 403 || [10, 200].includes(code)) return new LeadFailure("permissions", false);
  if (status >= 500 || error?.is_transient) return new LeadFailure("unavailable", true);
  return new LeadFailure("invalid_lead", false);
}

export async function fetchSyncPage(
  job: SyncJob,
  config: { version: string; token: string; pageId: string },
  get = fetch,
) {
  if (!/^v\d+\.\d+$/.test(config.version) || !config.token || !isId(job.target)) {
    throw new LeadFailure("credentials", false);
  }
  if (!day.test(job.date_from) || !day.test(job.date_to) || job.date_to < job.date_from ||
      job.batches >= 500 || (job.cursor && !cursorPattern.test(job.cursor))) {
    throw new LeadFailure("invalid_lead", false);
  }
  const since = Date.parse(`${job.date_from}T00:00:00Z`);
  const until = Date.parse(`${job.date_to}T00:00:00Z`) + 86_400_000;
  const resource = job.kind === "leads" ? `${job.target}/leads` : job.kind === "insights"
    ? `act_${job.target}/insights` : job.target;
  const url = new URL(`https://graph.facebook.com/${config.version}/${resource}`);
  const query = url.searchParams;
  if (job.kind === "connection") {
    query.set("fields", "id");
  } else {
    query.set("limit", "100");
    if (job.cursor) query.set("after", job.cursor);
  }
  if (job.kind === "leads") {
    query.set("fields", "id,created_time,form_id,ad_id");
    query.set("filtering", JSON.stringify([
      { field: "time_created", operator: "GREATER_THAN_OR_EQUAL", value: since / 1000 },
      { field: "time_created", operator: "LESS_THAN", value: until / 1000 },
    ]));
  } else if (job.kind === "insights") {
    query.set("fields", "account_id,account_currency,campaign_id,spend,date_start,date_stop");
    query.set("level", "campaign");
    query.set("time_increment", "1");
    query.set("time_range", JSON.stringify({ since: job.date_from, until: job.date_to }));
  }
  type GraphResult = {
    id?: string;
    account_id?: string;
    timezone_name?: string;
    data?: Record<string, unknown>[];
    paging?: { next?: unknown; cursors?: { after?: string } };
    error?: { code?: number; is_transient?: boolean };
  };
  const signal = AbortSignal.timeout(9000);
  const read = async (requestUrl: URL): Promise<GraphResult> => {
    let response: Response;
    let parsed: GraphResult;
    try {
      response = await get(requestUrl, {
        headers: { Authorization: `Bearer ${config.token}` },
        signal, redirect: "error",
      });
      parsed = parseMetaJson(await response.text()) as GraphResult;
    } catch {
      throw new LeadFailure("unavailable", true);
    }
    if (!response.ok || parsed?.error) throw graphFailure(response.status, parsed?.error);
    return parsed;
  };
  if (job.kind === "insights" && job.batches === 0) {
    const accountUrl = new URL(`https://graph.facebook.com/${config.version}/act_${job.target}`);
    accountUrl.searchParams.set("fields", "account_id,timezone_name");
    const account = await read(accountUrl);
    if (account?.account_id !== job.target) throw new LeadFailure("permissions", false);
    let zone: string | undefined;
    try {
      if (account.timezone_name) zone = new Intl.DateTimeFormat("en", { timeZone: account.timezone_name }).resolvedOptions().timeZone;
    } catch { /* An unknown timezone cannot align with the reporting cohort. */ }
    if (zone !== "Africa/Cairo") throw new LeadFailure("account_timezone", false);
  }
  const parsed = await read(url);
  if (job.kind === "connection") {
    if (parsed?.id !== job.target) throw new LeadFailure("permissions", false);
    return { rows: [], cursor: null };
  }
  if (!Array.isArray(parsed?.data) || parsed.data.length > 100) throw new LeadFailure("invalid_lead", false);
  const cursor = parsed.paging?.next ? parsed.paging.cursors?.after : null;
  if (parsed.paging?.next && (!cursor || !cursorPattern.test(cursor) || cursor === job.cursor)) {
    throw new LeadFailure("invalid_lead", false);
  }
  const rows: Record<string, string | null>[] = [];
  for (const row of parsed.data) {
    if (!row || typeof row !== "object") throw new LeadFailure("invalid_lead", false);
    if (job.kind === "leads") {
      const created = typeof row.created_time === "string" ? Date.parse(row.created_time) : NaN;
      if (!isId(row.id) || row.form_id !== job.target || !isId(config.pageId) || !Number.isFinite(created)) {
        throw new LeadFailure("invalid_lead", false);
      }
      if (created >= since && created < until) {
        rows.push({ lead_id: row.id, form_id: job.target, page_id: config.pageId, ad_id: isId(row.ad_id) ? row.ad_id : null });
      }
    } else {
      const { account_id, campaign_id, account_currency, date_start, date_stop, spend } = row;
      if (account_id !== job.target || !isId(campaign_id) || typeof account_currency !== "string" ||
          !/^[A-Z]{3}$/.test(account_currency) || typeof date_start !== "string" ||
          !day.test(date_start) || date_start !== date_stop || date_start < job.date_from ||
          date_start > job.date_to || typeof spend !== "string" || !/^\d{1,14}(\.\d{1,6})?$/.test(spend)) {
        throw new LeadFailure("invalid_lead", false);
      }
      rows.push({ account_id, campaign_id, currency: account_currency, metric_date: date_start, spend });
    }
  }
  return { rows, cursor: cursor ?? null };
}
