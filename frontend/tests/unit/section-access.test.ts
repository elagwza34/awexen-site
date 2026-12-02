import { describe, expect, it } from "vitest";
import { canViewGranularSection, resolveAdminSection } from "../../src/admin/sectionAccess";
import type { SectionKey } from "../../src/admin/types";

describe("dashboard permission routing", () => {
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
