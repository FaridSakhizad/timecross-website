/**
 * The 24-hour clock pages of single times: /{lang}/24-hour-clock/17. Only the times people ask
 * about ("17 horas é que horas?", "10 часов вечера — это сколько?"), by the Search Console queries
 * of November 2026; a time is added here and nothing else changes. Plain data and functions, used
 * by the page, its SEO texts, the router and the sitemap (tests/hourClockPages.test.mjs).
 */
import type { ClockTime, Hour } from './pages/hourClock.ts';

/** "HH:MM", in the order of the day. */
export const HOUR_PAGE_TIMES = [
  '00:00',
  '12:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
  '23:00',
] as const;

export type HourPageTime = (typeof HOUR_PAGE_TIMES)[number];

const HOUR_CLOCK_PATH = '/24-hour-clock/';

/** The time of a page: "17:00" → 17:00, "21:30" → 21:30. */
export function getHourPageClockTime(time: HourPageTime): ClockTime {
  const [hour, minute] = time.split(':').map(Number);

  return {
    hour: hour as Hour,
    minute: minute ?? 0,
  };
}

/** The slug of a time in the URL: "17" for a whole hour, "21-30" for a half. */
export function getHourPageSlug(time: HourPageTime) {
  const [hour, minute] = time.split(':');

  return minute === '00' ? hour! : `${hour}-${minute}`;
}

/** Path of a time's page: '/24-hour-clock/17'. */
export function getHourPagePath(time: HourPageTime) {
  return `${HOUR_CLOCK_PATH}${getHourPageSlug(time)}`;
}

/** The time of a slug that has a page, or null. */
export function getHourPageTime(slug: string): HourPageTime | null {
  return HOUR_PAGE_TIMES.find((time) => getHourPageSlug(time) === slug) ?? null;
}

/** The slug of a time page's path, or null for another path. */
export function getHourPagePathSlug(pagePath: string) {
  return pagePath.startsWith(HOUR_CLOCK_PATH) ? pagePath.slice(HOUR_CLOCK_PATH.length) : null;
}

/** The page of the time that starts at this hour, if there is one: for the rows of the table. */
export function getHourPageOfHour(hour: Hour): HourPageTime | null {
  return HOUR_PAGE_TIMES.find((time) => getHourPageClockTime(time).hour === hour && time.endsWith(':00')) ?? null;
}

/** The pages before and after a time's page, in the order of the day; none at the ends. */
export function getNeighbourHourPages(time: HourPageTime) {
  const index = HOUR_PAGE_TIMES.indexOf(time);

  return {
    previous: HOUR_PAGE_TIMES[index - 1] ?? null,
    next: HOUR_PAGE_TIMES[index + 1] ?? null,
  };
}
