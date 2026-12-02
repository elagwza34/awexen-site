import { assertEquals } from "jsr:@std/assert@1";
import { handleAiChatTest } from "./handler.ts";

Deno.test("only AI managers can call the provider and upstream errors do not disclose its body", async () => {
  const env = {
    SUPABASE_URL: "http://localhost:54321",
    SUPABASE_PUBLISHABLE_KEYS: "fixture-public",
    SUPABASE_SECRET_KEYS: "fixture-service",
    OPENROUTER_API_KEY: "fixture-provider",
  };
  const previous = Object.keys(env).map((name) => [name, Deno.env.get(name)] as const);
  const originalFetch = globalThis.fetch;
  let canManage = false;
  let providerCalls = 0;
  let providerError = false;
  for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === "/auth/v1/user") return Promise.resolve(Response.json({ id: "test-user" }));
    if (url.pathname === "/rest/v1/rpc/awexen_has_all_permissions") {
      assertEquals(JSON.parse(String(init?.body)), { requested_module: "ai", requested_actions: ["view", "manage"] });
      return Promise.resolve(Response.json(canManage));
    }
    if (url.pathname === "/rest/v1/ai_chat_settings") return Promise.resolve(Response.json([]));
    if (url.hostname === "openrouter.ai") {
      providerCalls += 1;
      return Promise.resolve(providerError
        ? new Response("sensitive upstream diagnostic", { status: 401 })
        : Response.json({ choices: [{ message: { content: "Fixture reply" } }] }));
    }
    throw new Error(`Unexpected fixture request: ${url.pathname}`);
  };

  const request = () => new Request("http://localhost/ai-chat-test", {
    method: "POST",
    headers: { authorization: "Bearer fixture-token", "content-type": "application/json" },
    body: "{}",
  });

  try {
    assertEquals((await handleAiChatTest(request())).status, 403);
    assertEquals(providerCalls, 0);
    canManage = true;
    const allowed = await handleAiChatTest(request());
    assertEquals(allowed.status, 200);
    assertEquals((await allowed.json()).reply, "Fixture reply");
    providerError = true;
    const failure = await handleAiChatTest(request());
    assertEquals(failure.status, 502);
    assertEquals((await failure.text()).includes("sensitive upstream diagnostic"), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
