import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { handleAdmin } from "./admin.ts";
import { ApiError, connectDatabase } from "./common.ts";

Deno.test("calculator admin operations require each grant and access only the requested records", async () => {
  const url = "http://localhost:54321";
  const revision = "00000000-0000-4000-8000-000000000301";
  const label = { en: "Website", ar: "Website" };
  const project = { id: "website", title: label, description: label, active: true, basePrice: 100 };
  const original = { settings: { currency: "EGP" }, projects: [project], sections: [], questions: [], rules: [] };
  const added = { ...original, projects: [project, { ...project, id: "store" }] };
  const removed = { ...original, projects: [] };
  const credentials = { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEYS: "fixture-public" };
  const previous = Object.keys(credentials).map((name) => [name, Deno.env.get(name)] as const);
  for (const [name, value] of Object.entries(credentials)) Deno.env.set(name, value);
  const originalFetch = globalThis.fetch;
  let grants = new Set<string>();
  const queries: string[] = [];
  const changes: string[] = [];
  globalThis.fetch = (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    if (path === "/auth/v1/user") return Promise.resolve(Response.json({ id: revision }));
    if (path.endsWith("/awexen_has_all_permissions")) {
      const payload = JSON.parse(String(init?.body));
      assertEquals(payload.requested_module, "calculator");
      return Promise.resolve(Response.json(payload.requested_actions.every((grant: string) => grants.has(grant))));
    }
    queries.push(path);
    if (path.endsWith("/calculator_get_metrics")) return Promise.resolve(Response.json({}));
    if (path.endsWith("/calculator_draft")) return Promise.resolve(Response.json({ config: original, revision }));
    if (path.endsWith("/calculator_live")) return Promise.resolve(Response.json(null));
    if (path.endsWith("/calculator_versions")) {
      const isVersion = new URL(String(input)).searchParams.has("id");
      return Promise.resolve(Response.json(isVersion ? [{ config: added }] : []));
    }
    if (path.endsWith("/calculator_quotations") || path.endsWith("/calculator_leads") || path.endsWith("/calculator_audit")) {
      return Promise.resolve(Response.json([{ id: revision }]));
    }
    if (path.endsWith("/calculator_change_draft")) {
      changes.push(JSON.parse(String(init?.body)).p_action);
      return Promise.resolve(Response.json({ config: original, revision }));
    }
    if (path.endsWith("/calculator_update_lead")) return Promise.resolve(Response.json(true));
    throw new Error(`Unexpected fixture request: ${path}`);
  };
  const db = connectDatabase(url, "fixture-service");
  const request = new Request(`${url}/calculator`, { headers: { authorization: "Bearer fixture-token" } });
  const cases = [
    ["admin-list", ["view", "view_financial"], {}],
    ["admin-analytics", ["view", "view_financial"], {}],
    ["admin-records", ["view", "view_sensitive", "view_financial"], { view: "leads" }],
    ["admin-records", ["view", "view_sensitive", "view_financial"], { view: "quotations" }],
    ["admin-records", ["view", "view_sensitive", "view_financial"], { view: "audit" }],
    ["admin-lead-status", ["view", "view_sensitive", "edit"], { id: revision, status: "contacted" }],
    ["admin-save", ["view", "edit", "view_financial", "create"], { revision, config: added }],
    ["admin-save", ["view", "edit", "view_financial", "delete"], { revision, config: removed }],
    ["admin-publish", ["view", "publish", "view_financial"], { revision }],
    ["admin-restore", ["view", "manage", "view_financial", "create"], { revision, versionId: revision }],
  ] as const;
  try {
    for (const [action, required, payload] of cases) {
      for (const missing of required) {
        grants = new Set(required.filter((grant) => grant !== missing));
        const writesBefore = changes.length;
        await assertRejects(() => handleAdmin(db, request, action, payload), ApiError, "permission required");
        assertEquals(changes.length, writesBefore, `${action} wrote data without ${missing}`);
      }
      grants = new Set(required);
      queries.length = 0;
      await handleAdmin(db, request, action, payload);
      if ("view" in payload) assertEquals(queries, [`/rest/v1/calculator_${payload.view}`]);
    }
    assertEquals(changes, ["save", "save", "publish", "restore"]);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
