import { getAnalyticsConfig, metaLocationSafe, optionalTrackingAllowed } from "./admin";

export const AWEXEN_META_PIXEL_ID = "1493202736107478";

const events = {
  PageView: "track",
  ViewContent: "track",
  Contact: "track",
  WhatsAppClick: "trackCustom",
  CalculatorStarted: "trackCustom",
  CalculatorCompleted: "trackCustom",
  Lead: "track",
  Schedule: "track",
  CompleteRegistration: "track",
  Purchase: "track",
} as const;

type PixelWindow = Window & {
  __awexenMetaStarted?: boolean;
  fbq?: (...args: unknown[]) => void;
};

export function metaPixelReady(): boolean {
  return optionalTrackingAllowed() && metaLocationSafe() &&
    getAnalyticsConfig().metaPixelId === AWEXEN_META_PIXEL_ID &&
    (window as PixelWindow).__awexenMetaStarted === true;
}

export function trackMetaEvent(event: keyof typeof events, eventId?: string) {
  try {
    if (!metaPixelReady()) return;
    const pixel = (window as PixelWindow).fbq;
    if (eventId) pixel?.(events[event], event, {}, { eventID: eventId });
    else pixel?.(events[event], event);
  } catch { /* Tracking must preserve site behavior. */ }
}
