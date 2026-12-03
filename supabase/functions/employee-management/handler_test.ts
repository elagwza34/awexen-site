import { assertEquals } from "jsr:@std/assert@1";
import { handleEmployeeRequest } from "./handler.ts";

Deno.test("employee creation requires authentication", async () => {
  const response = await handleEmployeeRequest(new Request("http://localhost/employee-management", {
    method: "POST",
    body: JSON.stringify({ action: "create", email: "employee@example.invalid", name: "Employee" }),
  }));
  assertEquals(response.status, 401);
});

Deno.test("employee administration rejects unsupported HTTP methods", async () => {
  const response = await handleEmployeeRequest(new Request("http://localhost/employee-management"));
  assertEquals(response.status, 405);
});

Deno.test("direct employee creation requires a grant and registers only the new Auth identity", async () => {
  const env = {
    SUPABASE_URL: "http://localhost:54321",
    SUPABASE_PUBLISHABLE_KEYS: "fixture-public",
    SUPABASE_SECRET_KEYS: "fixture-service",
    AWEXEN_EMPLOYEE_PASSWORD_REDIRECT: "http://localhost:5173/reset",
  };
  const previous = Object.keys(env).map((name) => [name, Deno.env.get(name)] as const);
  for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
  const fetchOriginal = globalThis.fetch;
  const calls: string[] = [];
  const createdId = "00000000-0000-4000-8000-000000000232";
  let canCreate = false;
  let registrationFails = false;
  let recoveryEmail: string | null = null;

  globalThis.fetch = (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    calls.push(path);
    if (path.endsWith("/has_awexen_role")) return Promise.resolve(Response.json(true));
    if (path.endsWith("/awexen_has_permission")) return Promise.resolve(Response.json(canCreate));
    if (path === "/auth/v1/user") return Promise.resolve(Response.json({ id: "verified-inviter" }));
    if (path === "/auth/v1/admin/users") {
      assertEquals(JSON.parse(String(init?.body)), {
        email: "employee@example.invalid",
        password: "fixture-password-only",
        email_confirm: true,
        user_metadata: { full_name: "Employee" },
      });
      return Promise.resolve(Response.json({ id: createdId }));
    }
    if (path === `/auth/v1/admin/users/${createdId}`) {
      assertEquals(init?.method, "DELETE");
      return Promise.resolve(Response.json({}));
    }
    if (path.endsWith("/awexen_employee_recovery_email")) return Promise.resolve(Response.json(recoveryEmail));
    if (path === "/auth/v1/recover") {
      assertEquals(JSON.parse(String(init?.body)).email, recoveryEmail);
      return Promise.resolve(Response.json({}));
    }
    if (path.endsWith("/awexen_register_invited_employee")) {
      assertEquals(new Headers(init?.headers).get("apikey"), "fixture-service");
      assertEquals(JSON.parse(String(init?.body)), {
        inviter_id: "verified-inviter",
        invited_user_id: createdId,
        employee_name: "Employee",
      });
      return Promise.resolve(registrationFails
        ? Response.json({ message: "fixture failed" }, { status: 403 })
        : Response.json(null));
    }
    throw new Error(`Unexpected request: ${path}`);
  };

  const request = (password = "fixture-password-only") => new Request("http://localhost/employee-management", {
    method: "POST",
    headers: { authorization: "Bearer fixture-token" },
    body: JSON.stringify({
      action: "create",
      email: "employee@example.invalid",
      name: "Employee",
      password,
      employeeId: "ignored-user",
      inviterId: "ignored-inviter",
    }),
  });

  try {
    const denied = await handleEmployeeRequest(request());
    assertEquals(denied.status, 403);
    assertEquals(calls, ["/rest/v1/rpc/has_awexen_role", "/rest/v1/rpc/awexen_has_permission"]);
    canCreate = true;
    assertEquals((await handleEmployeeRequest(request("short"))).status, 400);
    assertEquals(calls.includes("/auth/v1/admin/users"), false);
    const permitted = await handleEmployeeRequest(request());
    assertEquals(permitted.status, 201);
    assertEquals(await permitted.json(), { ok: true });
    assertEquals(calls.slice(-3), ["/auth/v1/user", "/auth/v1/admin/users", "/rest/v1/rpc/awexen_register_invited_employee"]);
    registrationFails = true;
    const rolledBack = await handleEmployeeRequest(request());
    assertEquals(rolledBack.status, 409);
    assertEquals((await rolledBack.json()).code, "registration_rolled_back");
    assertEquals(calls.at(-1), `/auth/v1/admin/users/${createdId}`);
    const resetRequest = () => new Request("http://localhost/employee-management", {
      method: "POST",
      headers: { authorization: "Bearer fixture-token" },
      body: JSON.stringify({ action: "reset", employeeId: "00000000-0000-4000-8000-000000000232" }),
    });
    const deniedRecovery = await handleEmployeeRequest(resetRequest());
    assertEquals(deniedRecovery.status, 403);
    assertEquals(calls.includes("/auth/v1/recover"), false);
    recoveryEmail = "employee@example.invalid";
    const allowedRecovery = await handleEmployeeRequest(resetRequest());
    assertEquals(allowedRecovery.status, 200);
    assertEquals(calls.slice(-2), ["/rest/v1/rpc/awexen_employee_recovery_email", "/auth/v1/recover"]);
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
