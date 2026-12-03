import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { corsHeaders, jsonResponse } from "../_shared/http.ts";
import { supabasePublishableKey, supabaseSecretKey } from "../_shared/supabase-keys.ts";
import { hasStaffPermission, hasStaffRole } from "../_shared/staff-access.ts";

export async function handleEmployeeRequest(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method !== "POST") return jsonResponse(request, { error: "Method not allowed" }, 405);

  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer \S+$/i.test(authorization)) return jsonResponse(request, { error: "Sign in required" }, 401);
  if (!(await hasStaffRole(authorization, ["owner", "admin"]))) {
    return jsonResponse(request, { error: "Employee administration access required" }, 403);
  }

  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const key = supabasePublishableKey();
  const secret = supabaseSecretKey();
  const redirect = Deno.env.get("AWEXEN_EMPLOYEE_PASSWORD_REDIRECT")?.trim();
  if (!url || !key || !secret) return jsonResponse(request, { error: "Employee service unavailable" }, 503);

  const payload = await request.json().catch(() => null);
  const actor = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });

  if (payload?.action === "create") {
    if (!(await hasStaffPermission(authorization, "users", "create"))) {
      return jsonResponse(request, { error: "Employee creation permission required" }, 403);
    }
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const password = typeof payload.password === "string" ? payload.password : "";
    if (!name || name.length > 180 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(request, { error: "Invalid employee name or email" }, 400);
    }
    if (password.trim().length < 12 || new TextEncoder().encode(password).length > 72) {
      return jsonResponse(request, { error: "Invalid employee password length" }, 400);
    }
    const creator = await actor.auth.getUser(authorization.slice(7));
    if (creator.error || !creator.data.user) {
      return jsonResponse(request, { error: "Sign in required" }, 401);
    }
    const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const created = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: name },
    });
    if (created.error || !created.data.user) {
      return jsonResponse(request, { error: "Employee account could not be created" }, 409);
    }
    const record = await admin.rpc("awexen_register_invited_employee", {
      inviter_id: creator.data.user.id,
      invited_user_id: created.data.user.id,
      employee_name: name,
    });
    if (record.error) {
      const cleanup = await admin.auth.admin.deleteUser(created.data.user.id);
      const error = cleanup.error
        ? "Account was created but employee registration needs manual completion"
        : "Employee registration failed and the new account was removed";
      return jsonResponse(request, { error, code: cleanup.error ? "registration_incomplete" : "registration_rolled_back" }, 409);
    }
    return jsonResponse(request, { ok: true }, 201);
  }

  if (payload?.action === "reset") {
    if (!(await hasStaffPermission(authorization, "users", "reset_password"))) {
      return jsonResponse(request, { error: "Employee password reset permission required" }, 403);
    }
    if (typeof payload.employeeId !== "string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(payload.employeeId)) {
      return jsonResponse(request, { error: "Invalid employee ID" }, 400);
    }
    if (!redirect) return jsonResponse(request, { error: "Password recovery unavailable" }, 503);
    const employee = await actor.rpc("awexen_employee_recovery_email", { employee: payload.employeeId });
    if (employee.error || !employee.data) return jsonResponse(request, { error: "Employee access unavailable" }, 403);
    const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const reset = await auth.auth.resetPasswordForEmail(employee.data, { redirectTo: redirect });
    if (reset.error) return jsonResponse(request, { error: "Password setup email could not be sent" }, 409);
    return jsonResponse(request, { ok: true });
  }

  return jsonResponse(request, { error: "Unsupported employee action" }, 400);
}
