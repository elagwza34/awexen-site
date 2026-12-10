import type { SupabaseClient } from "@supabase/supabase-js";
import { metaLocationSafe, optionalTrackingAllowed } from "./admin";
import { hasOptionalConsent } from "./consent";
import { supabasePublishableKey, supabaseUrl } from "./supabaseConfig";

const consentKey = "awexen-meta-consent-token";
const sessionPrefix = "awexen-meta-consent-session:";
const sessionTtl = 48 * 60 * 60 * 1000;
const tokenPattern = /^[a-f0-9]{64}$/;
const pendingWithdrawals = new Set<string>();

function consentToken() {
  try {
    if (!optionalTrackingAllowed() || !metaLocationSafe()) return null;
    const storage = window.localStorage;
    const saved = storage.getItem(consentKey);
    const savedSession = saved && storage.getItem(sessionPrefix + saved);
    const stillActive = saved && tokenPattern.test(saved) && savedSession?.startsWith("active:") &&
      Number(savedSession.slice(7)) > Date.now();
    const token = stillActive ? saved : Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, "0")).join("");
    // Keep concurrent tab-issued tokens independently revocable.
    storage.setItem(sessionPrefix + token, `active:${Date.now() + sessionTtl}`);
    storage.setItem(consentKey, token);
    return token;
  } catch {
    return null;
  }
}

function existingCookie(name: string) {
  try {
    const entry = document.cookie.split(";").map(value => value.trim()).find(value => value.startsWith(`${name}=`));
    return entry ? decodeURIComponent(entry.slice(name.length + 1)).slice(0, 240) : null;
  } catch {
    return null;
  }
}

async function sendWithdrawal(token: string) {
  if (!supabaseUrl || !supabasePublishableKey || pendingWithdrawals.has(token)) return;
  pendingWithdrawals.add(token);
  try {
    const result = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/awexen_meta_capi_withdraw`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: supabasePublishableKey,
        "Content-Type": "application/json",
        ...(supabasePublishableKey.startsWith("eyJ") ? { Authorization: `Bearer ${supabasePublishableKey}` } : {}),
      },
      body: JSON.stringify({ consent_token: token }),
    });
    if (result.ok && await result.json() === true) {
      window.localStorage.removeItem(sessionPrefix + token);
    }
  } catch { /* Retain the token for the next consent reconciliation. */ }
  finally {
    pendingWithdrawals.delete(token);
  }
}

export function reconcileMetaCapiConsent() {
  try {
    const storage = window.localStorage;
    const accepted = hasOptionalConsent();
    if (!accepted) storage.removeItem(consentKey);
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (!key?.startsWith(sessionPrefix)) continue;
      const token = key.slice(sessionPrefix.length);
      if (!tokenPattern.test(token)) continue;
      const [state, expiry] = storage.getItem(key)?.split(":") ?? [];
      if (!(Number(expiry) > Date.now())) {
        storage.removeItem(key);
        continue;
      }
      if (accepted && state !== "withdraw") continue;
      storage.setItem(key, `withdraw:${expiry}`);
      void sendWithdrawal(token);
    }
  } catch { /* Storage denial must never prevent consent withdrawal from other integrations. */ }
}

export async function submitWebsiteLead(
  client: SupabaseClient, source: "contact" | "quote", id: string, fields: Record<string, string>,
) {
  const token = consentToken();
  if (!token) {
    const table = source === "contact" ? "contact_messages" : "quote_requests";
    const { error } = await client.from(table).insert([fields]);
    if (error) throw error;
    return;
  }
  const result = await client.rpc("awexen_submit_meta_website_lead", {
    source_kind: source,
    submission_id: id,
    consent_token: token,
    fields,
    fbp: existingCookie("_fbp"),
    fbc: existingCookie("_fbc"),
  });
  if (result.error) throw result.error;
  if (!hasOptionalConsent()) reconcileMetaCapiConsent();
}
