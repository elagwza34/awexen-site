import { fetchSyncPage, type SyncJob } from "./sync.ts";
import { LeadFailure } from "./graph.ts";

const job: SyncJob = {
  id: "job", lease_id: "lease", kind: "leads", target: "123", date_from: "2026-12-01",
  date_to: "2026-12-02", cursor: null, batches: 0,
};
const credentials = { version: "v27.0", token: "local-test", pageId: "456" };

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
}

Deno.test("reconciliation preserves IDs and reuses only the opaque cursor", async () => {
  const page = await fetchSyncPage(job, credentials, async (input, init) => {
    equal(new URL(String(input)).pathname, "/v27.0/123/leads");
    equal(new Headers(init?.headers).get("Authorization"), "Bearer local-test");
    return new Response('{"data":[{"id":120247719247890139,"form_id":123,"created_time":"2026-12-01T05:00:00Z"},{"id":"28","form_id":"123","created_time":"2026-11-01T05:00:00Z"}],"paging":{"cursors":{"after":"next_1"},"next":"https://example.invalid"}}');
  });
  equal(page.cursor, "next_1");
  equal(page.rows.length, 1);
  equal(page.rows[0].lead_id, "120247719247890139");
  await fetchSyncPage({ ...job, cursor: page.cursor }, credentials, async input => {
    const url = new URL(String(input));
    equal(url.origin, "https://graph.facebook.com");
    equal(url.searchParams.get("after"), "next_1");
    return Response.json({ data: [] });
  });
});

Deno.test("campaign synchronization accepts validated daily spend from the configured account", async () => {
  const page = await fetchSyncPage({ ...job, kind: "insights", target: "789" }, credentials, async input => {
    const url = new URL(String(input));
    if (url.pathname === "/v27.0/act_789") {
      equal(url.searchParams.get("fields"), "account_id,timezone_name");
      return Response.json({ account_id: "789", timezone_name: "Africa/Cairo" });
    }
    equal(url.pathname, "/v27.0/act_789/insights");
    return Response.json({ data: [{ account_id: "789", campaign_id: "123", account_currency: "EGP", date_start: "2026-12-01", date_stop: "2026-12-01", spend: "240.32" }] });
  });
  equal(page.rows[0].spend, "240.32");
  equal(page.cursor, null);
});

Deno.test("rejects account spend that cannot align with the Cairo reporting cohort", async () => {
  try {
    await fetchSyncPage({ ...job, kind: "insights", target: "789" }, credentials, async input => {
      equal(new URL(String(input)).pathname, "/v27.0/act_789");
      return Response.json({ account_id: "789", timezone_name: "UTC" });
    });
  } catch (error) {
    if (error instanceof LeadFailure && error.code === "account_timezone" && !error.retryable) return;
    throw error;
  }
  throw new Error("Expected account timezone mismatch");
});

Deno.test("rate limits are retryable and Graph messages are redacted", async () => {
  try {
    await fetchSyncPage(job, credentials, async () => Response.json({ error: { code: 4, message: "Graph response details" } }, { status: 429 }));
  } catch (error) {
    if (error instanceof LeadFailure && error.message === "rate_limit" && error.retryable) return;
    throw error;
  }
  throw new Error("Expected retryable failure");
});
