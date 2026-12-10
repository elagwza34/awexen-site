import { buildEvent, sendEvent, DeliveryError, type Job } from "./capi.ts";

const now = Date.parse("2026-12-10T12:00:01Z");
const eventId = "00000000-0000-4000-8000-000000000003";
const website: Job = {
  id: "00000000-0000-4000-8000-000000000001",
  lease_id: "00000000-0000-4000-8000-000000000002",
  event_id: eventId,
  event_name: "Lead",
  event_time: "2026-12-10T12:00:00Z",
  stream: "website",
  source_url: "https://awexen.com/contact",
  user_data: { em: ["ab".repeat(32)], client_user_agent: "Example agent", forbidden: "private" },
};

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Unexpected event");
}

Deno.test("website payload uses the browser event ID and required matching data only", () => {
  equal(buildEvent(website, now), {
    event_name: "Lead", event_id: eventId, event_time: 1796904000, action_source: "website",
    event_source_url: "https://awexen.com/contact",
    user_data: { em: ["ab".repeat(32)], client_user_agent: "Example agent" },
  });
});

Deno.test("CRM payload preserves the original lead ID without hashing", () => {
  const job: Job = {
    ...website, stream: "crm", event_id: "crm:120247719247890139:QualifiedLead",
    event_name: "QualifiedLead", source_url: null, user_data: { lead_id: "120247719247890139", em: ["ab".repeat(32)] },
  };
  equal(buildEvent(job, now), {
    event_name: "QualifiedLead", event_id: job.event_id, event_time: 1796904000,
    action_source: "system_generated", user_data: { lead_id: "120247719247890139" },
    custom_data: { event_source: "crm", lead_event_source: "AWEXEN" },
  });
});

Deno.test("rejects unsupported milestones, expired events, and unsanitized URLs", () => {
  const cases = [
    { code: "invalid_event", job: { ...website, event_name: "Purchase" } },
    { code: "invalid_event", job: { ...website, source_url: "https://awexen.com/contact?email=private" } },
    { code: "expired", job: { ...website, event_time: "2026-12-07T12:00:00Z" } },
  ];
  for (const { code, job } of cases) {
    try { buildEvent(job, now); }
    catch (error) {
      if (error instanceof DeliveryError && error.code === code) continue;
      throw error;
    }
    throw new Error("Expected rejected event");
  }
});

const config = { dataset: "1493202736107478", token: "fake-token", version: "v27.0", testCode: "TEST123" };
Deno.test("sends the test code and keeps access tokens out of request URLs", async () => {
  await sendEvent(website, config, async (url, options) => {
    equal(String(url), "https://graph.facebook.com/v27.0/1493202736107478/events");
    equal(new Headers(options?.headers).get("Authorization"), "Bearer fake-token");
    equal(JSON.parse(String(options?.body)).test_event_code, "TEST123");
    return Response.json({ events_received: 1 });
  }, now);
});

Deno.test("writes the exact Meta lead identifier as a JSON number on the wire", async () => {
  await sendEvent({ ...website, stream: "crm", event_name: "QualifiedLead",
    event_id: "crm:120247719247890139:QualifiedLead", user_data: { lead_id: "120247719247890139" },
  }, config, async (_url, options) => {
    if (!String(options?.body).includes('"lead_id":120247719247890139}')) throw new Error("Lead ID was rounded");
    return Response.json({ events_received: 1 });
  }, now);
});

Deno.test("requires Meta acknowledgement and classifies errors without exposing the response body", async () => {
  const choices = [
    { status: 200, json: { events_received: 0 }, code: "invalid_event", retryable: false },
    { status: 400, json: { error: { code: 190, message: "private" } }, code: "credentials", retryable: false },
    { status: 429, json: { error: {} }, code: "rate_limit", retryable: true },
    { status: 500, json: { error: {} }, code: "unavailable", retryable: true },
  ];
  for (const choice of choices) {
    try { await sendEvent(website, config, async () => Response.json(choice.json, { status: choice.status }), now); }
    catch (error) {
      if (error instanceof DeliveryError && error.code === choice.code && error.retryable === choice.retryable) continue;
      throw error;
    }
    throw new Error("Expected Graph failure");
  }
});
