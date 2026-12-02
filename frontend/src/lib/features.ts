export const FEATURES = {
  pms: false,
  /** زرار تسجيل الدخول في الهيدر والقائمة الجانبية. */
  showLoginButton: false,
  /** حاسبة تكلفة المشروع — تظهر بعد اعتماد الأسعار ونشر أول نسخة. */
  calculator: false,
} as const;

/** True when a route belongs to a feature that is currently hidden. */
export function isRouteHidden(path: string): boolean {
  if (!FEATURES.pms && path.startsWith("/pms")) return true;
  if (!FEATURES.calculator && path.replace(/\/+$/, "") === "/project-calculator") return true;
  return false;
}

/** Filters a link list down to the routes that are currently visible. */
export function visibleLinks<T extends { to?: string; key?: string }>(links: T[]): T[] {
  return links.filter((link) => {
    const target = link.to ?? link.key ?? "";
    // Anchors such as "/#pricing" only care about their path part.
    const path = target.split("#")[0];
    return !isRouteHidden(path);
  });
}