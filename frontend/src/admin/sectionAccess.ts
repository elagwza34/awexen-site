import type { SectionKey } from "./types";

const viewRequirements: Partial<Record<SectionKey, readonly string[]>> = {
  overview: ["view"],
  analytics: ["view"],
  monitoring: ["view"],
  calculator: ["view", "view_financial"],
  pricing: ["view"],
  blog: ["view"],
  jobs: ["view"],
  ai: ["view"],
  offers: ["view", "view_financial"],
  messages: ["view", "view_sensitive"],
  initiative: ["view", "view_sensitive"],
  newsletter: ["view", "view_sensitive"],
  applications: ["view", "view_sensitive"],
  inquiries: ["view", "view_sensitive"],
  clients: ["view", "view_sensitive"],
  quotes: ["view", "view_sensitive", "view_financial"],
  settings: ["view"],
  support: ["view", "view_sensitive"],
  portfolio: ["view"],
  trusted_logos: ["view"],
  knowledge: ["view"],
};

export function canViewGranularSection(section: SectionKey, permissions: ReadonlySet<string>): boolean | undefined {
  const allowed = viewRequirements[section]?.every((action) => permissions.has(`${section}.${action}`));
  if (section === "clients") {
    return Boolean(allowed && (permissions.has("clients.view_all") || permissions.has("clients.view_assigned")));
  }
  return allowed;
}

export function resolveAdminSection(requested: string | null, visible: ReadonlySet<SectionKey>): SectionKey {
  if (requested && visible.has(requested as SectionKey)) return requested as SectionKey;
  return visible.has("overview") ? "overview" : visible.values().next().value ?? "overview";
}
