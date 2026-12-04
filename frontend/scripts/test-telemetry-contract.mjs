import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { telemetryBrowser, telemetryOS, telemetryRoute, validTelemetryEvent } from "../src/shared/telemetry-contract.ts";

const base = { kind: "runtime", rating: "event", route: "offers", build: "6b36d0f", browser: "edge", os: "windows" };

test("accepts only closed event fields, including supported vital ratings", () => {
  assert.equal(validTelemetryEvent(base), true);
  assert.equal(validTelemetryEvent({ ...base, kind: "inp", rating: "poor" }), true);
  assert.equal(validTelemetryEvent({ ...base, kind: "inp" }), false);
  assert.equal(validTelemetryEvent({ ...base, rating: "poor" }), false);
  assert.equal(validTelemetryEvent({ ...base, message: "test private data" }), false);
  assert.equal(validTelemetryEvent({ ...base, route: "/client-quote" }), false);
  assert.equal(validTelemetryEvent({ ...base, build: "undefined" }), false);
});

test("reduces route and user agent to coarse categories without identifiers", () => {
  assert.equal(telemetryRoute("/secret-client"), "offers");
  assert.equal(telemetryRoute("/awexen/clients"), "admin");
  assert.equal(telemetryBrowser("Mozilla/5.0 Chrome/159.0 Edg/159.1 Safari/537.36"), "edge");
  assert.equal(telemetryOS("Mozilla/5.0 (Linux; Android 17; device123)"), "android");
});

test("frontend-only build modules match their Edge counterparts", () => {
  for (const path of ["telemetry-contract.ts", "calculator/engine.ts", "calculator/structure-access.ts"]) {
    const browser = readFileSync(new URL("../src/shared/" + path, import.meta.url), "utf8");
    const edge = readFileSync(new URL("../../supabase/functions/_shared/" + path, import.meta.url), "utf8");
    assert.equal(browser.replace(/\r\n/g, "\n"), edge.replace(/\r\n/g, "\n"), path);
  }
});
