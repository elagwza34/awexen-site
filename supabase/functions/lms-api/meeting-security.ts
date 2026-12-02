import { HttpError } from "../_shared/http.ts";

export type LiveMeeting = {
  lesson_id: string;
  provider: "zoom" | "google_meet";
  meeting_url: string;
  meeting_id?: string | null;
  meeting_password?: string | null;
  host_url?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
};

export const PARTICIPANT_MEETING_COLUMNS =
  "id,lesson_id,provider,meeting_url,meeting_id,meeting_password,starts_at,ends_at,created_at,updated_at";

export function participantMeeting(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const {
    id,
    lesson_id,
    provider,
    meeting_url,
    meeting_id,
    meeting_password,
    starts_at,
    ends_at,
    created_at,
    updated_at,
  } = row;
  return {
    id,
    lesson_id,
    provider,
    meeting_url,
    meeting_id,
    meeting_password,
    starts_at,
    ends_at,
    created_at,
    updated_at,
  };
}

export async function createZoomMeeting(
  input: { topic: string; startsAt?: string | null; endsAt?: string | null },
  secret: (name: string) => string,
  request: typeof fetch = fetch,
): Promise<LiveMeeting | null> {
  const accountId = secret("ZOOM_ACCOUNT_ID");
  const clientId = secret("ZOOM_CLIENT_ID") || secret("ZOOM_API_KEY");
  const clientSecret = secret("ZOOM_CLIENT_SECRET") ||
    secret("ZOOM_API_SECRET");
  if (!accountId || !clientId || !clientSecret) return null;

  try {
    const basic = btoa(`${clientId}:${clientSecret}`);
    const tokenRes = await request(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${
        encodeURIComponent(accountId)
      }`,
      {
        method: "POST",
        headers: { Authorization: `Basic ${basic}` },
      },
    );
    if (!tokenRes.ok) throw new Error();
    const tokenData = await tokenRes.json() as { access_token?: unknown };
    if (typeof tokenData.access_token !== "string" || !tokenData.access_token) {
      throw new Error();
    }

    const duration = input.startsAt && input.endsAt
      ? Math.max(
        15,
        Math.round(
          (new Date(input.endsAt).getTime() -
            new Date(input.startsAt).getTime()) / 60000,
        ),
      )
      : 60;
    const meetingRes = await request(
      "https://api.zoom.us/v2/users/me/meetings",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: input.topic,
          type: 2,
          start_time: input.startsAt ?? undefined,
          duration,
          settings: { join_before_host: false },
        }),
      },
    );
    if (!meetingRes.ok) throw new Error();
    const meeting = await meetingRes.json() as Record<string, unknown>;
    return {
      lesson_id: "",
      provider: "zoom",
      meeting_url: String(meeting.join_url ?? ""),
      meeting_id: meeting.id != null ? String(meeting.id) : null,
      meeting_password: meeting.password != null
        ? String(meeting.password)
        : null,
      host_url: meeting.start_url != null ? String(meeting.start_url) : null,
      starts_at: input.startsAt ?? null,
      ends_at: input.endsAt ?? null,
    };
  } catch {
    throw new HttpError(502, "تعذّر إنشاء اجتماع Zoom.");
  }
}
