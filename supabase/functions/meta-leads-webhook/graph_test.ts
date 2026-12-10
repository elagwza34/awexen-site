import { fetchLead, LeadFailure } from "./graph.ts";

const leadId = "120247719247890139";
const formId = "1631113988238356";
const fixture = '{"id":120247719247890139,"form_id":1631113988238356,"created_time":"2026-12-10T12:00:00+0000","campaign_id":"120247719247890140","field_data":[{"name":"full_name","values":["Test Fixture"]},{"name":"actual_budget_key","values":["10000-15000"]}]}';

Deno.test("maps configured keys and preserves unavailable fields and attribution", async () => {
  const lead = await fetchLead("v27.0", "test", leadId, formId,
    { name: "full_name", budget: "actual_budget_key" }, async () => new Response(fixture));
  if (lead.name !== "Test Fixture" || lead.qualification.budget !== "10000-15000" ||
      lead.qualification.timeline !== null || lead.campaign_id !== "120247719247890140") throw new Error("Mapping mismatch");
});

Deno.test("classifies expired tokens and retries transient Graph errors", async () => {
  const cases = [[190, 400, "credentials", false], [4, 400, "rate_limit", true], [1, 500, "unavailable", true]] as const;
  for (const [code, status, expected, retry] of cases) {
    try {
      await fetchLead("v27.0", "test", leadId, formId, {}, async () =>
        new Response(JSON.stringify({ error: { code } }), { status }));
    } catch (error) {
      if (error instanceof LeadFailure && error.code === expected && error.retryable === retry) continue;
      throw error;
    }
    throw new Error("Expected Graph failure");
  }
});
