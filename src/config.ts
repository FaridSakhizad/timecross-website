export const SITE_NAME = 'TimeCross';
export const SITE_URL = 'https://timecross.app';
export const SEO_IMAGE_PATH = '/og-image.jpg';
/** A shared event drawn as a link preview, with the event's query (see server/eventImage.ts). */
export const EVENT_IMAGE_PATH = '/og/event.jpg';
export const SUPPORT_EMAIL = 'support@timecross.app';
export const CONTACT_FORM_TO_EMAIL = SUPPORT_EMAIL;
export const CONTACT_FORM_FROM_EMAIL = 'contact-form@timecross.net';
export const CONTACT_API_PATH = '/api/contact';
/** Turnstile `action`: the widget in ContactForm sends it, the Worker checks it. */
export const TURNSTILE_ACTION = 'contact';
/** Contact form field lengths: `maxLength` in the form, checked again by the Worker. */
export const CONTACT_FIELD_MAX_LENGTH: Record<'name' | 'email' | 'message', number> = {
  name: 100,
  // The longest address SMTP allows.
  email: 254,
  message: 5000,
};
export const BUY_ME_A_COFFEE_URL = 'https://buy.stripe.com/fZu4gsf6z0M6bROfrrasg00';
export const APP_STORE_URL = 'https://apps.apple.com/ca/app/timecross-world-clock/id6770122132';
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.faridsakhizad.timecross';
export const ANDROID_APK_URL = 'https://pub-38082d37764b4709b5dd898662301c5e.r2.dev/TimeCross_v1.0.1.apk';
/**
 * App Store Connect's provider token (App Analytics → Campaigns): with it, a store link carries the
 * button it came from ("ct"), and installs from the website show up by campaign. Empty: plain links.
 */
export const APP_STORE_PROVIDER_TOKEN: string = '';
/** POST: the website's analytics events, which the Worker passes on to PostHog (see src/analytics). */
export const EVENTS_API_PATH = '/api/e';
/** The PostHog project's key (public, as in any web page that uses PostHog). Empty: events go nowhere. */
export const POSTHOG_PROJECT_KEY: string = 'phc_o7WMD4bBHBj4KiTbqF7CHxxGqpeFwNN9FB3QMprY6Uzz';
export const COPYRIGHT_HOLDER = 'Farid Sakhizad';
export const COPYRIGHT_YEAR = 2026;

/**
 * Switches for features that changed how a whole part of the site works: both on now, kept as
 * switches until the release shows whether the old behaviour can go.
 */
export const FEATURES: Record<'shareEvent' | 'timeOnlyFrame', boolean> = {
  /** "Share event" in the planner: a link that opens the selected meeting in someone else's planner. */
  shareEvent: true,
  /**
   * The planner's frame picks only the meeting's time: it spans every city, is drawn across all of
   * them and has only side handles; who the meeting is for is checked in its card. Off: a frame
   * is a rectangle of cities and hours with eight handles.
   */
  timeOnlyFrame: true,
};
