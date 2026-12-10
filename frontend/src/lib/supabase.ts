import { createClient } from "@supabase/supabase-js";
import { supabasePublishableKey, supabaseUrl } from "./supabaseConfig";
export { supabasePublishableKey, supabaseUrl } from "./supabaseConfig";

// Capture the callback marker before Supabase removes the Auth fragment.
export const passwordCallback = typeof window !== "undefined" && window.location.pathname === "/reset-password"
  ? new URLSearchParams(window.location.hash.slice(1))
  : null;

export const hasValidSupabaseConfig =
  Boolean(supabaseUrl) &&
  Boolean(supabasePublishableKey) &&
  !supabasePublishableKey?.includes("YOUR_") &&
  !supabasePublishableKey?.includes("REPLACE");

export const supabase = hasValidSupabaseConfig
  ? createClient(supabaseUrl!, supabasePublishableKey!)
  : null;
