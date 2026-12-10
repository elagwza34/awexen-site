import { afterEach, describe, expect, it, vi } from "vitest";
import { getAnalyticsConfig, metaLocationSafe, optionalTrackingAllowed } from "../../src/lib/admin";
import { AWEXEN_META_PIXEL_ID, trackMetaEvent } from "../../src/lib/metaPixel";

vi.mock("../../src/lib/admin", () => ({
  getAnalyticsConfig: vi.fn(),
  metaLocationSafe: vi.fn(),
  optionalTrackingAllowed: vi.fn(),
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function setup() {
  const fbq = vi.fn();
  vi.stubGlobal("window", { __awexenMetaStarted: true, fbq });
  vi.mocked(getAnalyticsConfig).mockReturnValue({ analyticsId: "", googleTagId: "", metaPixelId: AWEXEN_META_PIXEL_ID });
  vi.mocked(optionalTrackingAllowed).mockReturnValue(true);
  vi.mocked(metaLocationSafe).mockReturnValue(true);
  return fbq;
}

describe("Meta browser events", () => {
  it("checks current consent and URL safety before every emission", () => {
    const fbq = setup();
    vi.mocked(optionalTrackingAllowed).mockReturnValue(false);
    trackMetaEvent("PageView");
    vi.mocked(optionalTrackingAllowed).mockReturnValue(true);
    vi.mocked(metaLocationSafe).mockReturnValue(false);
    trackMetaEvent("PageView");
    expect(fbq).not.toHaveBeenCalled();
  });

  it("uses the correct Meta API and sends only the business event ID", () => {
    const fbq = setup();
    trackMetaEvent("Lead", "fixture-id");
    trackMetaEvent("WhatsAppClick");
    expect(fbq.mock.calls).toEqual([
      ["track", "Lead", {}, { eventID: "fixture-id" }],
      ["trackCustom", "WhatsAppClick"],
    ]);
  });
});
