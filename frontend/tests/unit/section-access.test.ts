import { describe, expect, it } from "vitest";
import { canViewGranularSection, resolveAdminSection } from "../../src/admin/sectionAccess";
import type { SectionKey } from "../../src/admin/types";

describe("dashboard permission routing", () => {
  it("requires an explicit CRM visibility scope in addition to basic CRM access", () => {
    const base = ["clients.view", "clients.view_sensitive"];
    expect(canViewGranularSection("clients", new Set(base))).toBe(false);
    expect(canViewGranularSection("clients", new Set([...base, "clients.view_assigned"]))).toBe(true);
    expect(canViewGranularSection("clients", new Set([...base, "clients.view_all"]))).toBe(true);
    expect(canViewGranularSection("clients", new Set(["clients.view", "clients.view_all"]))).toBe(false);
  });
  it("requires the analytics view grant for navigation and direct URL resolution", () => {
    expect(canViewGranularSection("analytics", new Set(["monitoring.view"]))).toBe(false);
    expect(resolveAdminSection("analytics", new Set(["overview"]))).toBe("overview");
    expect(canViewGranularSection("analytics", new Set(["analytics.view"]))).toBe(true);
    expect(resolveAdminSection("analytics", new Set(["overview", "analytics"]))).toBe("analytics");
  });
  it("requires the financial grant for offers and calculators", () => {
    expect(canViewGranularSection("offers", new Set(["offers.view"]))).toBe(false);
    expect(canViewGranularSection("calculator", new Set(["calculator.view", "offers.view_financial"]))).toBe(false);
    expect(canViewGranularSection("calculator", new Set(["calculator.view", "calculator.view_financial"]))).toBe(true);
  });

  it("requires sensitive access to an inbox and keeps unrelated module grants independent", () => {
    const grants = new Set(["blog.view", "applications.view", "applications.view_sensitive"]);
    expect(canViewGranularSection("blog", grants)).toBe(true);
    expect(canViewGranularSection("applications", grants)).toBe(true);
    expect(canViewGranularSection("newsletter", grants)).toBe(false);
  });

  it("allows a direct URL only when the section is visible", () => {
    const sections = new Set<SectionKey>(["blog", "inquiries"]);
    expect(resolveAdminSection("inquiries", sections)).toBe("inquiries");
    expect(resolveAdminSection("users", sections)).toBe("blog");
    expect(resolveAdminSection("jobs", new Set(["overview", "blog"]))).toBe("overview");
  });
});
