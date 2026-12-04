/**
 * The time zone conversion pages: /{lang}/time-zone-converter/est-to-pst. A zone here is what
 * people type ("EST", "IST"), kept as the IANA zone that observes it, so daylight saving time is
 * followed: "EST" in summer is New York's EDT. Plain data and functions, used by the page, its SEO
 * texts, the router and the sitemap (tests/timeZoneConversions.test.mjs).
 */
import { getTimeZoneOffsetMinutes } from './utils/time.ts';

type ZoneDefinition = {
  timezone: string;
  /** The abbreviation in standard time, which names the page ("EST"). */
  standard: string;
  /** The abbreviation in daylight saving time ("EDT"), for zones that switch. */
  daylight?: string;
};

/** The zones, translated in `zoneNames` of every language ("US Eastern Time"). */
export const ZONES = {
  utc: { timezone: 'UTC', standard: 'UTC' },
  gmt: { timezone: 'UTC', standard: 'GMT' },
  est: { timezone: 'America/New_York', standard: 'EST', daylight: 'EDT' },
  cst: { timezone: 'America/Chicago', standard: 'CST', daylight: 'CDT' },
  mst: { timezone: 'America/Denver', standard: 'MST', daylight: 'MDT' },
  pst: { timezone: 'America/Los_Angeles', standard: 'PST', daylight: 'PDT' },
  cet: { timezone: 'Europe/Berlin', standard: 'CET', daylight: 'CEST' },
  eet: { timezone: 'Europe/Athens', standard: 'EET', daylight: 'EEST' },
  msk: { timezone: 'Europe/Moscow', standard: 'MSK' },
  ist: { timezone: 'Asia/Kolkata', standard: 'IST' },
  sgt: { timezone: 'Asia/Singapore', standard: 'SGT' },
  jst: { timezone: 'Asia/Tokyo', standard: 'JST' },
  aest: { timezone: 'Australia/Sydney', standard: 'AEST', daylight: 'AEDT' },
  brt: { timezone: 'America/Sao_Paulo', standard: 'BRT' },
} as const satisfies Record<string, ZoneDefinition>;

export type ZoneId = keyof typeof ZONES;

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];

/**
 * The listed conversions: in the sitemap and the search index, linked from the converter and from
 * every conversion's page; switched off with `enabled`. Both directions are searched ("est to pst",
 * "pst to est"), each is a page. Any other two zones have a page too, kept out of the index.
 */
export const ZONE_CONVERSIONS: readonly { zones: readonly [ZoneId, ZoneId]; enabled: boolean }[] = [
  { zones: ['utc', 'est'], enabled: true },
  { zones: ['est', 'utc'], enabled: true },
  { zones: ['est', 'pst'], enabled: true },
  { zones: ['pst', 'est'], enabled: true },
  { zones: ['utc', 'pst'], enabled: true },
  { zones: ['cst', 'est'], enabled: true },
  { zones: ['gmt', 'est'], enabled: true },
  { zones: ['utc', 'ist'], enabled: true },
  { zones: ['est', 'ist'], enabled: true },
  { zones: ['ist', 'est'], enabled: true },
  { zones: ['pst', 'ist'], enabled: true },
  { zones: ['gmt', 'ist'], enabled: true },
  { zones: ['cet', 'est'], enabled: true },
  { zones: ['est', 'cet'], enabled: true },
  { zones: ['utc', 'cet'], enabled: true },
];

export type ZoneConversion = {
  /** "est-to-pst" */
  slug: string;
  zones: readonly [ZoneId, ZoneId];
  /** One of ZONE_CONVERSIONS; any other conversion's page is kept out of the index. */
  isListed: boolean;
};

const SLUG_SEPARATOR = '-to-';

function getConversionSlug([from, to]: readonly [ZoneId, ZoneId]) {
  return `${from}${SLUG_SEPARATOR}${to}`;
}

function isZoneId(value: string): value is ZoneId {
  return value in ZONES;
}

export function getZoneConversions(): ZoneConversion[] {
  return ZONE_CONVERSIONS
    .filter((conversion) => conversion.enabled)
    .map(({ zones }) => ({ slug: getConversionSlug(zones), zones, isListed: true }));
}

/** The conversion at a URL slug, listed or not; null for anything else and for a zone to itself. */
export function getZoneConversion(slug: string): ZoneConversion | null {
  const listed = getZoneConversions().find((conversion) => conversion.slug === slug);

  if (listed) {
    return listed;
  }

  const [from = '', to = '', ...rest] = slug.split(SLUG_SEPARATOR);

  if (rest.length || !isZoneId(from) || !isZoneId(to) || from === to) {
    return null;
  }

  return { slug, zones: [from, to], isListed: false };
}

/** The slug of two zones' page: "est-to-pst". */
export function getZoneConversionSlug(zones: readonly [ZoneId, ZoneId]) {
  return getConversionSlug(zones);
}

/**
 * The abbreviation a zone goes by at a moment: "EDT" for "EST" in summer. Daylight saving time
 * moves the clock forward, so the zone's smaller offset of the year is its standard time.
 */
export function getZoneAbbreviation(zoneId: ZoneId, date: Date) {
  const zone: ZoneDefinition = ZONES[zoneId];

  if (!zone.daylight) {
    return zone.standard;
  }

  const year = date.getUTCFullYear();
  const standardOffset = Math.min(
    getTimeZoneOffsetMinutes(zone.timezone, new Date(Date.UTC(year, 0, 1))),
    getTimeZoneOffsetMinutes(zone.timezone, new Date(Date.UTC(year, 6, 1))),
  );

  return getTimeZoneOffsetMinutes(zone.timezone, date) > standardOffset ? zone.daylight : zone.standard;
}

/** "UTC+5:30", "UTC−4", "UTC": a zone's offset at a moment. */
export function formatUtcOffset(zoneId: ZoneId, date: Date) {
  const minutes = getTimeZoneOffsetMinutes(ZONES[zoneId].timezone, date);

  if (minutes === 0) {
    return 'UTC';
  }

  const sign = minutes > 0 ? '+' : '−';
  const hours = Math.floor(Math.abs(minutes) / 60);
  const rest = Math.abs(minutes) % 60;

  return `UTC${sign}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
}
