import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { metaLocationSafe, optionalTrackingAllowed } from "../../src/lib/admin";
import { hasOptionalConsent } from "../../src/lib/consent";
import { reconcileMetaCapiConsent, submitWebsiteLead } from "../../src/lib/metaCapi";

vi.mock("../../src/lib/admin", () => ({ metaLocationSafe: vi.fn(), optionalTrackingAllowed: vi.fn() }));
vi.mock("../../src/lib/consent", () => ({ hasOptionalConsent: vi.fn() }));
vi.mock("../../src/lib/supabaseConfig", () => ({ supabaseUrl: "https://supabase.example.test", supabasePublishableKey: "sb_publishable_fixture" }));

const eventId = "d137fffb-a5e1-454b-90a8-2cdc7730c11f";
const fields = { email: "fixture@example.test" };

function fixture() {
  const store = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: {
    get length() { return store.size; },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, data: string) => store.set(key, data),
    removeItem: (key: string) => store.delete(key),
  } });
  vi.stubGlobal("document", { cookie: "_fbp=fb.1.1760000000000.123; unrelated=private" });
  vi.mocked(metaLocationSafe).mockReturnValue(true);
  vi.mocked(optionalTrackingAllowed).mockReturnValue(true);
  vi.mocked(hasOptionalConsent).mockReturnValue(true);
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const insert = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn().mockReturnValue({ insert });
  return { store, rpc, from, insert, client: { rpc, from } as unknown as SupabaseClient };
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("Website CAPI consent and deduplication", () => {
  it("submits the same ID for both delivery paths and sends only eligible cookies", async () => {
    const { rpc, from, client } = fixture();
    await submitWebsiteLead(client, "contact", eventId, fields);
    await submitWebsiteLead(client, "contact", eventId, fields);
    expect(rpc).toHaveBeenCalledWith("awexen_submit_meta_website_lead", {
      source_kind: "contact", submission_id: eventId, consent_token: expect.stringMatching(/^[a-f0-9]{64}$/),
      fields, fbp: "fb.1.1760000000000.123", fbc: null,
    });
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(from).not.toHaveBeenCalled();
  });

  it("preserves form submission with consent rejected and never sends tracking data", async () => {
    const { rpc, from, insert, client, store } = fixture();
    vi.mocked(optionalTrackingAllowed).mockReturnValue(false);
    vi.mocked(hasOptionalConsent).mockReturnValue(false);
    await submitWebsiteLead(client, "quote", eventId, fields);
    expect(from).toHaveBeenCalledWith("quote_requests");
    expect(insert).toHaveBeenCalledWith([fields]);
    expect(rpc).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it("schedules withdrawal before vendor reload and removes the token on acknowledgement", async () => {
    const { client, rpc, store } = fixture();
    await submitWebsiteLead(client, "contact", eventId, fields);
    const { consent_token } = rpc.mock.calls[0][1];
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => true });
    vi.stubGlobal("fetch", fetch);
    vi.mocked(hasOptionalConsent).mockReturnValue(false);
    reconcileMetaCapiConsent();
    expect(fetch).toHaveBeenCalledWith("https://supabase.example.test/rest/v1/rpc/awexen_meta_capi_withdraw",
      expect.objectContaining({ keepalive: true, body: JSON.stringify({ consent_token }) }));
    await vi.waitFor(() => expect(store.size).toBe(0));
  });

  it("withdraws concurrent tab tokens and retries when submission commit has not been confirmed", async () => {
    const { client, rpc, store } = fixture();
    await submitWebsiteLead(client, "contact", eventId, fields);
    const first = rpc.mock.calls[0][1].consent_token;
    // Two tabs can read an empty current-token slot before either writes it.
    store.delete("awexen-meta-consent-token");
    await submitWebsiteLead(client, "quote", eventId, fields);
    const second = rpc.mock.calls[1][1].consent_token;
    expect(second).not.toBe(first);
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => false });
    vi.stubGlobal("fetch", fetch);
    vi.mocked(hasOptionalConsent).mockReturnValue(false);
    reconcileMetaCapiConsent();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(store.size).toBe(2);
    fetch.mockResolvedValue({ ok: true, json: async () => true });
    await vi.waitFor(() => {
      reconcileMetaCapiConsent();
      expect(store.size).toBe(0);
    });
  });
});
