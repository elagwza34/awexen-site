const collectionNames = ["projects","sections","questions","rules","templates"] as const;

function entries(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.map((entry: unknown) => entry && typeof entry === "object" ? entry as Record<string, unknown> : {})
    : [];
}

function structure(value: unknown): Map<string, number> {
  const config = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const counts = new Map<string, number>();
  const collect = (records: Record<string, unknown>[], path: string[]) => {
    records.forEach((entry, index) => {
      const identifier = typeof entry.id === "string" && entry.id ? entry.id : index;
      const qualified = [...path, JSON.stringify(identifier)];
      const key = JSON.stringify(qualified);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (entry.archived === true && path[0] === "projects") {
        const archived = JSON.stringify([...qualified,"archived"]);
        counts.set(archived, (counts.get(archived) ?? 0) + 1);
      }
      if (path[0] === "questions" || path[0] === "templates") {
        if (path.length === 1) {
          collect(entries(entry.options), [...qualified,"options"]);
          collect(entries(entry.itemFields), [...qualified,"itemFields"]);
        }
      }
    });
  };
  for (const group of collectionNames) collect(entries(config[group]), [group]);
  return counts;
}

export function requiredStructureActions(before: unknown, after: unknown): ("create" | "delete")[] {
  const previous = structure(before);
  const next = structure(after);
  const actions = new Set<"create" | "delete">();
  for (const [key, count] of next) {
    if (count > (previous.get(key) ?? 0)) actions.add(key.endsWith(',"archived"]') ? "delete" : "create");
  }
  for (const [key, count] of previous) {
    if (count > (next.get(key) ?? 0)) actions.add(key.endsWith(',"archived"]') ? "create" : "delete");
  }
  return [...actions];
}
