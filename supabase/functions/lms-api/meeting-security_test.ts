import { createZoomMeeting, participantMeeting } from "./meeting-security.ts";

const sentinel = "synthetic-provider-credential";
const input = { topic: "Fixture lesson" };
const config = new Map([
  ["ZOOM_ACCOUNT_ID", "fixture-account"],
  ["ZOOM_CLIENT_ID", "fixture-client"],
  ["ZOOM_CLIENT_SECRET", sentinel],
]);

Deno.test("authorized server operation uses synthetic credentials and returns only meeting data", async () => {
  const requests: Request[] = [];
  const meeting = await createZoomMeeting(
    input,
    (name) => config.get(name) ?? "",
    (url, init) => {
      requests.push(new Request(url, init));
      return Promise.resolve(
        requests.length === 1
          ? Response.json({ access_token: sentinel })
          : Response.json({
            id: 1,
            join_url: "https://example.test/join",
            start_url: "https://example.test/host",
          }),
      );
    },
  );
  if (
    requests[0]?.headers.get("authorization") !==
      `Basic ${btoa("fixture-client:" + sentinel)}`
  ) {
    throw new Error(
      "Server OAuth request did not use the configured credentials",
    );
  }
  if (requests[1]?.headers.get("authorization") !== `Bearer ${sentinel}`) {
    throw new Error("Provider request did not use the issued token");
  }
  if (
    meeting?.meeting_url !== "https://example.test/join" ||
    JSON.stringify(meeting).includes(sentinel)
  ) {
    throw new Error("Unexpected provider meeting output");
  }
});

Deno.test("missing server credentials never call the provider", async () => {
  const meeting = await createZoomMeeting(input, () => "", () => {
    throw new Error("Provider request with no credentials");
  });
  if (meeting !== null) throw new Error("Expected an unavailable provider");
});

Deno.test("upstream OAuth and meeting errors omit sensitive response content", async () => {
  for (const failureCall of [1, 2]) {
    let calls = 0;
    try {
      await createZoomMeeting(
        input,
        (name) => config.get(name) ?? "",
        () => {
          return Promise.resolve(
            ++calls === failureCall
              ? new Response(sentinel, { status: 502 })
              : Response.json({ access_token: sentinel }),
          );
        },
      );
      throw new Error("Expected a provider failure");
    } catch (error) {
      if (
        !(error instanceof Error) || !("status" in error) ||
        error.status !== 502 ||
        JSON.stringify(error).includes(sentinel) ||
        error.message.includes(sentinel)
      ) {
        throw new Error("Unexpected or unsanitized provider error");
      }
    }
  }
});

Deno.test("meeting projection excludes host URLs and unknown fields", () => {
  const result = participantMeeting({
    meeting_url: "https://example.test/join",
    provider: "zoom",
    meeting_password: "fixture-participant-passcode",
    host_url: sentinel,
    unexpected_credential: sentinel,
  });
  if (
    result.meeting_url !== "https://example.test/join" ||
    result.meeting_password !== "fixture-participant-passcode" ||
    JSON.stringify(result).includes(sentinel) ||
    "host_url" in result || "unexpected_credential" in result
  ) {
    throw new Error(
      "Meeting projection did not preserve the participant contract",
    );
  }
});
