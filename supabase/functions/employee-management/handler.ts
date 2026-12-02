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
  if (!url || !key || !secret || !redirect) return jsonResponse(request, { error: "Employee service unavailable" }, 503);

  const payload = await request.json().catch(() => null);
  const actor = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });

  if (payload?.action === "invite") {
    if (!(await hasStaffPermission(authorization, "users", "create"))) {
      return jsonResponse(request, { error: "Employee creation permission required" }, 403);
    }
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!name || name.length > 180 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(request, { error: "Invalid employee name or email" }, 400);
    }
    const inviter = await actor.auth.getUser(authorization.slice(7));
    if (inviter.error || !inviter.data.user) {
      return jsonResponse(request, { error: "Sign in required" }, 401);
    }
    const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const invite = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: name }, redirectTo: redirect });
    if (invite.error || !invite.data.user) {
      return jsonResponse(request, { error: "Invitation could not be sent" }, 409);
    }
    const record = await admin.rpc("awexen_register_invited_employee", {
      inviter_id: inviter.data.user.id,
      invited_user_id: invite.data.user.id,
      employee_name: name,
    });
    if (record.error) {
      return jsonResponse(request, { error: "Invitation sent. The employee record needs manual completion." }, 409);
    }
    return jsonResponse(request, { ok: true }, 201);
  }

  if (payload?.action === "reset") {
    if (!(await hasStaffRole(authorization, ["owner"]))) {
      return jsonResponse(request, { error: "Owner access required" }, 403);
    }
    if (!(await hasStaffPermission(authorization, "users", "reset_password"))) {
      return jsonResponse(request, { error: "Employee password reset permission required" }, 403);
    }
    const directory = await actor.rpc("awexen_rbac_directory");
    if (directory.error) return jsonResponse(request, { error: "Employee access unavailable" }, 403);
    const employee = (directory.data?.employees as { id: string; role: string; email: string }[] | undefined)
      ?.find((candidate) => candidate.id === payload.employeeId);
    if (!employee?.email || employee.role === "owner") return jsonResponse(request, { error: "Employee not found" }, 404);
    const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const reset = await auth.auth.resetPasswordForEmail(employee.email, { redirectTo: redirect });
    if (reset.error) return jsonResponse(request, { error: "Password setup email could not be sent" }, 409);
    return jsonResponse(request, { ok: true });
  }

  return jsonResponse(request, { error: "Unsupported employee action" }, 400);
}
