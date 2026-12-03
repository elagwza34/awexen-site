import { assertEquals } from "jsr:@std/assert@1";
import { handleKnowledgePdf } from "./handler.ts";

Deno.test("knowledge extraction requires manage before processing the uploaded PDF", async () => {
  const pdf = await Deno.readFile(new URL("../../tests/fixtures/rbac-local/knowledge-document.pdf", import.meta.url));
  const env = { SUPABASE_URL: "http://localhost:54321", SUPABASE_PUBLISHABLE_KEYS: "fixture-public" };
  const previous = Object.keys(env).map((name) => [name, Deno.env.get(name)] as const);
  const originalFetch = globalThis.fetch;
  let canManage = false;
  for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
  globalThis.fetch = (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    if (path === "/auth/v1/user") return Promise.resolve(Response.json({ id: "fixture-user" }));
    assertEquals(path, "/rest/v1/rpc/awexen_has_all_permissions");
    assertEquals(JSON.parse(String(init?.body)), {
      requested_module: "knowledge", requested_actions: ["view", "create", "manage"],
    });
    return Promise.resolve(Response.json(canManage));
  };
  const request = () => {
    const form = new FormData();
    form.set("file", new File([pdf], "knowledge.pdf", { type: "application/pdf" }));
    return new Request("http://localhost/knowledge", {
      method: "POST", headers: { authorization: "Bearer fixture-token" }, body: form,
    });
  };
  try {
    assertEquals((await handleKnowledgePdf(request())).status, 403);
    canManage = true;
    const allowed = await handleKnowledgePdf(request());
    assertEquals(allowed.status, 200);
    assertEquals((await allowed.json()).chunks, ["AWEXEN knowledge authorization fixture."]);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
