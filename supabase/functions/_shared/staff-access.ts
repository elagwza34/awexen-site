import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { supabasePublishableKey } from "./supabase-keys.ts";

async function checkStaffAccess(authorization: string, rpc: string, args: Record<string, unknown>): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const key = supabasePublishableKey();
  if (!url || !key) return false;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const result = await client.rpc(rpc, args);
  return !result.error && result.data === true;
}

export function hasStaffRole(authorization: string, roles: string[]): Promise<boolean> {
  return checkStaffAccess(authorization, "has_awexen_role", { allowed_roles: roles });
}

export function hasStaffPermission(authorization: string, module: string, action: string): Promise<boolean> {
  return checkStaffAccess(authorization, "awexen_has_permission", {
    requested_module: module,
    requested_action: action,
  });
}

export function hasStaffPermissions(authorization: string, module: string, actions: string[]): Promise<boolean> {
  return checkStaffAccess(authorization, "awexen_has_all_permissions", {
    requested_module: module,
    requested_actions: actions,
  });
}
