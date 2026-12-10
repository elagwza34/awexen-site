import { supabase } from "../../lib/supabase";

export async function metaRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error("Database unavailable");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export function cairoDay(offset = 0) {
  const cairo = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const date = new Date(`${cairo}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

