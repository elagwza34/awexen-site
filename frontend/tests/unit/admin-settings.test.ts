import { afterEach, expect, it, vi } from "vitest";
import { readStoredSettings, STORAGE_KEY, writeStoredSettings } from "../../src/lib/admin";

afterEach(() => vi.unstubAllGlobals());

it("preserves safe legacy settings and removes retired fields from browser storage", () => {
  let stored = JSON.stringify({ name: "Fixture", zoomApiSecret: "synthetic-secret", googleMeetCredentials: "synthetic-json" });
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => key === STORAGE_KEY ? stored : null,
      setItem: (_key: string, value: string) => { stored = value; },
    },
  });

  expect(readStoredSettings()).toEqual({ name: "Fixture" });
  expect(JSON.parse(stored)).toEqual({ name: "Fixture" });

  const untrusted = { name: "Updated", zoomApiSecret: "synthetic-secret" };
  writeStoredSettings(untrusted);
  expect(JSON.parse(stored)).toEqual({ name: "Updated" });
});
