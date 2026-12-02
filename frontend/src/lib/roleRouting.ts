import type { Session } from "@supabase/supabase-js";
import type { AdminRole } from "../admin/types";

const STAFF_ROLES: AdminRole[] = ["owner", "admin", "editor", "hr", "support"];

export type DashboardAccess = {
  role: "admin" | "public";
  path: "/awexen" | "/";
  adminRole: AdminRole | null;
};

export async function loadDashboardAccess(session: Session): Promise<DashboardAccess> {
  const { supabase } = await import("./supabase");
  if (!supabase) throw new Error("Authentication unavailable");
  const profile = await supabase.from("profiles").select("role").eq("user_id", session.user.id).maybeSingle();
  if (profile.error) throw profile.error;
  const role = profile.data?.role as AdminRole | undefined;
  if (role && STAFF_ROLES.includes(role)) {
    const verified = await supabase.rpc("has_awexen_role", { allowed_roles: [role] });
    if (verified.error) throw verified.error;
    if (verified.data === true) return { role: "admin", path: "/awexen", adminRole: role };
  }
  const granted = await supabase.rpc("awexen_has_any_dashboard_access");
  if (granted.error) throw granted.error;
  return granted.data === true
    ? { role: "admin", path: "/awexen", adminRole: "viewer" }
    : { role: "public", path: "/", adminRole: null };
}
