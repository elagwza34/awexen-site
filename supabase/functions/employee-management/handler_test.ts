import { assertEquals } from "jsr:@std/assert@1";
import { handleEmployeeRequest } from "./handler.ts";

Deno.test("employee invitation requires authentication", async () => {
  const response = await handleEmployeeRequest(new Request("http://localhost/employee-management", {
    method: "POST",
    body: JSON.stringify({ action: "invite", email: "employee@example.invalid", name: "Employee" }),
  }));
  assertEquals(response.status, 401);
});

Deno.test("employee administration rejects unsupported HTTP methods", async () => {
  const response = await handleEmployeeRequest(new Request("http://localhost/employee-management"));
  assertEquals(response.status, 405);
});
