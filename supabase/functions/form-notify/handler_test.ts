import assert from "node:assert/strict";
import { handleFormNotify } from "./handler.ts";

Deno.test("notifications use the patched SMTP transport and preserve authenticated API fallback", async () => {
  const server = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const encoder = new TextEncoder();
  const delivered: string[] = [];
  const smtp = (async () => {
    using connection = await server.accept();
    const write = async (line: string) => { await connection.write(encoder.encode(line + "\r\n")); };
    await write("220 fixture.local SMTP ready");
    const reader = connection.readable.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let sendingData = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        for (let end = buffer.indexOf("\r\n"); end !== -1; end = buffer.indexOf("\r\n")) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (sendingData) {
            if (line === ".") {
              await write("250 queued");
              return;
            }
            delivered.push(line);
          } else if (line.startsWith("EHLO ")) await write("250-fixture.local\r\n250 AUTH PLAIN");
          else if (line.startsWith("AUTH PLAIN ")) await write("235 authenticated");
          else if (line.startsWith("MAIL FROM:") || line.startsWith("RCPT TO:")) await write("250 accepted");
          else if (line === "DATA") {
            sendingData = true;
            await write("354 send message");
          } else throw new Error(`Unexpected SMTP command: ${line.split(" ", 1)[0]}`);
        }
      }
    } finally {
      reader.releaseLock();
    }
  })();
  const env = {
    SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEYS: "fixture-service",
    SMTP_HOST: "127.0.0.1", SMTP_PORT: String(server.addr.port), SMTP_USER: "from@example.invalid",
    SMTP_PASS: "fixture-password", SMTP_FROM: "from@example.invalid",
    HOSTINGER_MAIL_TOKEN: "fixture-mail-token", HOSTINGER_MAIL_FROM: "from@example.invalid",
  };
  const previous = Object.keys(env).map((key) => [key, Deno.env.get(key)] as const);
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const originalFetch = globalThis.fetch;
  let apiCalls = 0;
  globalThis.fetch = (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === "/rest/v1/email_notify_config") return Promise.resolve(Response.json([
      { enabled: true, recipients: ["recipient@example.invalid"], secret: "fixture-trigger" },
    ]));
    if (path === "/rest/v1/site_settings") return Promise.resolve(Response.json([]));
    if (path === "/api/v1/me") {
      return Promise.resolve(Response.json({ data: { mailboxes: [{ address: "from@example.invalid", resourceId: "fixture" }] } }));
    }
    if (path === "/api/v1/mailboxes/fixture/send") {
      apiCalls++;
      assert.deepEqual(JSON.parse(String(init?.body)).to, ["recipient@example.invalid"]);
      return Promise.resolve(Response.json({}));
    }
    throw new Error(`Unexpected test request: ${path}`);
  };
  const request = (secret: string) => new Request("http://localhost/form-notify", {
    method: "POST", headers: { "x-form-notify-secret": secret },
    body: JSON.stringify({ subject: "Fixture notification", text: "Synthetic message" }),
  });
  try {
    assert.equal((await handleFormNotify(request("invalid"))).status, 401);
    assert.equal(apiCalls, 0);
    const sent = await handleFormNotify(request("fixture-trigger"));
    assert.deepEqual(await sent.json(), { ok: true, sent: 1, via: "smtp" });
    await smtp;
    assert(delivered.includes("Subject: Fixture notification"));
    Deno.env.delete("SMTP_HOST");
    const fallback = await handleFormNotify(request("fixture-trigger"));
    assert.deepEqual(await fallback.json(), { ok: true, sent: 1, via: "mail-api" });
    assert.equal(apiCalls, 1);
  } finally {
    server.close();
    await smtp.catch(() => {});
    globalThis.fetch = originalFetch;
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
