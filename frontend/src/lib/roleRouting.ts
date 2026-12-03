import type { Session } from "@supabase/supabase-js";
import type { AdminRole } from "../admin/types";

const STAFF_ROLES: AdminRole[] = ["owner", "admin", "editor", "hr", "support"];

export type DashboardAccess = {
  role: "admin" | "public";
  path: "/awexen" | "/";
  adminRole: AdminRole | null;
};

export async function loadDashboardAccess(session: Session): Promise<DashboardAccess> {
  const role = STAFF_ROLES.find((staffRole) => staffRole === session.user.app_metadata.role);
  if (role) return { role: "admin", path: "/awexen", adminRole: role };
  return { role: "public", path: "/", adminRole: null };
}
