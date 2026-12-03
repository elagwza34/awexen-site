import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyBackend } from "./check-production-backend.mjs";

const project = { url: new URL("https://example.supabase.co/"), key: "test" };
function fixture(change = () => undefined) {
  return async (url, request) => {
    assert.equal(url.origin, project.url.origin);
    assert.equal(request.method, "POST");
    assert.deepEqual(JSON.parse(request.body), { action: "config" });
    return change("calculator") ?? Response.json({ versionId: null, config: null });
  };
}

test("accepts the public calculator backend contract", async () => {
  assert.equal((await verifyBackend(project, fixture())).length, 1);
});

test("rejects static fallback HTML and broken calculator payloads", async () => {
  await assert.rejects(verifyBackend(project, fixture(() => new Response("<html></html>"))), /Calculator published/);
  await assert.rejects(verifyBackend(project, fixture(() => Response.json({ config: {} }))), /Calculator published/);
});
