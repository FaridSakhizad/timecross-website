import { getCityIdByGeonameId } from './cities';
import { formatEventDate, getEventSummaryRow } from './components/TimelineGrid/shared/eventSummary';
import { getEventLinkLanguage, getEventParams, readGridEventUrlState } from './components/TimelineGrid/shared/eventUrlState';
import {
  APP_STORE_URL,
  EVENT_IMAGE_PATH,
  GOOGLE_PLAY_URL,
  SEO_IMAGE_PATH,
  SITE_NAME,
  SITE_URL,
} from './config';
import {
  getHourPageClockTime,
  getHourPagePathSlug,
  getHourPageTime,
  type HourPageTime,
} from './hourClockPages';
import { SUPPORTED_LANGUAGES } from './i18n';
import { translate, type TranslationKey, type TranslationValues } from './i18n/dictionaries';
import { getIntlLocale } from './i18n/intlLocale';
import {
  getCanonicalLanguagePath,
  stripLanguageFromPathname,
} from './i18n/languageRouting';
import { format24h, get12hParts } from './pages/hourClock';
import {
  PAGES,
  getCanonicalPagePath,
  getPageIdByPath,
  getTimeDifferenceSlug,
  getZoneConversionPathSlug,
  type Page,
} from './routes';
import { isSupportedLanguage, type AppLanguage, type StoredCity } from './settings';
import { getCityPair, type CityPair } from './timeDifference';
import {
  getDifferenceSentence,
  getPairCityNames,
  getTimeDifferenceFaq,
  getZoneDifferenceSentence,
  type PairTextContext,
} from './timeDifferenceTexts';
import { ZONES, getZoneConversion } from './timeZoneConversions';

type SeoJsonLdSchema = { id: string; value: unknown };

/** A tag managed in <head>: the server renders it, the client replaces it on navigation. */
export type HeadTag = {
  name: 'meta' | 'link' | 'script';
  attributes: Record<string, string>;
  /** Text content (JSON-LD scripts). */
  content?: string;
};

function getAbsoluteUrl(pathname: string) {
  return new URL(pathname, SITE_URL).toString();
}

// Brazilian Portuguese is the default one ("pt"); the European version serves Portugal and the
// Portuguese-speaking countries outside Brazil (as getPortugueseVariant in languageRouting does).
const HREFLANGS: Partial<Record<AppLanguage, string[]>> = {
  pt: ['pt-PT', 'pt-AO', 'pt-MZ', 'pt-CV', 'pt-GW', 'pt-ST', 'pt-TL', 'pt-MO'],
  'pt-BR': ['pt-BR', 'pt'],
};

const WEB_TOOL_SEO_KEYS = new Set<string>(['worldClock', 'meetingTimePlanner', 'timeZoneConverter', 'hourClock']);

/** The questions of a page's FAQ block, repeated in its FAQPage schema. */
const FAQ_SCHEMA_KEYS: Partial<Record<string, { title: TranslationKey; text: TranslationKey }[]>> = {
  timeZoneConverter: (['what', 'dst', 'cities', 'offsets'] as const).map((id) => ({
    title: `timeZoneConverter.faq.${id}.title`,
    text: `timeZoneConverter.faq.${id}.text`,
  })),
  hourClock: (['midnight', 'noon', 'convert', 'military'] as const).map((id) => ({
    title: `hourClock.faq.${id}.title`,
    text: `hourClock.faq.${id}.text`,
  })),
};

function getHreflangs(language: AppLanguage): string[] {
  return HREFLANGS[language] ?? [language];
}

/** The city pair of a time difference page, or null for another path. */
function getPagePair(pagePath: string) {
  const slug = getTimeDifferenceSlug(pagePath);

  return slug === null ? null : getCityPair(slug);
}

function getPairTextContext(language: AppLanguage, pair: CityPair): PairTextContext {
  return {
    t: (key, values) => translate(language, key, values),
    language,
    pair,
    now: new Date(),
  };
}

/**
 * What the texts of a single time's page fill in: "17:00", "17", "5:00 PM" and the time as people
 * say it, "5 horas da tarde" (the table's words, which name whole hours only).
 */
export function getHourPageTextValues(language: AppLanguage, time: HourPageTime): TranslationValues {
  const clockTime = getHourPageClockTime(time);
  const { time: clock, period } = get12hParts(clockTime);
  const time12 = `${clock} ${translate(language, `hourClock.${period}`)}`;

  return {
    time24: format24h(clockTime),
    hour24: String(clockTime.hour).padStart(2, '0'),
    time12,
    spoken: clockTime.minute === 0 ? translate(language, `hourClock.spoken.${clockTime.hour}`) : time12,
  };
}

/** The conversion of a time zone conversion page, or null for another path. */
function getPageZoneConversion(pagePath: string) {
  const slug = getZoneConversionPathSlug(pagePath);

  return slug === null ? null : getZoneConversion(slug);
}

/** What the SEO texts of a page fill in: a time, two zones, or the cities and the difference of a pair. */
function getSeoTextValues(language: AppLanguage, pagePath: string): TranslationValues | undefined {
  const conversion = getPageZoneConversion(pagePath);

  if (conversion) {
    const [from, to] = conversion.zones;
    const t = (key: TranslationKey, values?: TranslationValues) => translate(language, key, values);

    return {
      from: ZONES[from].standard,
      to: ZONES[to].standard,
      fromName: t(`zoneNames.${from}`),
      toName: t(`zoneNames.${to}`),
      difference: getZoneDifferenceSentence(t, language, conversion.zones, new Date()),
    };
  }

  const timeSlug = getHourPagePathSlug(pagePath);
  const time = timeSlug === null ? null : getHourPageTime(timeSlug);

  if (time) {
    return getHourPageTextValues(language, time);
  }

  const pair = getPagePair(pagePath);

  if (!pair) {
    return undefined;
  }

  const context = getPairTextContext(language, pair);

  return {
    ...getPairCityNames(context.t, pair),
    difference: getDifferenceSentence(context),
  };
}

/** <title> of any URL, the 404 page included. */
export function getPageTitle(language: AppLanguage, pathname: string) {
  const pagePath = stripLanguageFromPathname(pathname);
  const pageId = getPageIdByPath(pagePath);

  return pageId
    ? translate(language, `seo.pages.${PAGES[pageId].seoKey}.title`, getSeoTextValues(language, pagePath))
    : translate(language, 'seo.notFound.title');
}

/** The SEO texts and URLs of a page, by its path without the language: '/world-clock'. */
export function getSeoMetadata(language: AppLanguage, pagePath: string) {
  const pageId = getPageIdByPath(pagePath);

  if (!pageId) {
    throw new Error(`No page at ${pagePath}`);
  }

  const page: Page = PAGES[pageId];
  const { seoKey, isIndexed } = page;
  const hasCanonicalElsewhere = 'canonicalPage' in page;
  const canonicalUrl = getAbsoluteUrl(getCanonicalLanguagePath(language, getCanonicalPagePath(pagePath)));
  const values = getSeoTextValues(language, pagePath);
  // A page with a canonical elsewhere stays indexable, so search engines follow the canonical.
  const isIndexable = isIndexed || hasCanonicalElsewhere;
  // A pair nobody searches for, reached by its URL: a page for people, not for the index.
  const isUnlistedPair = getPagePair(pagePath)?.isListed === false || getPageZoneConversion(pagePath)?.isListed === false;

  return {
    canonicalUrl,
    description: translate(language, `seo.pages.${seoKey}.description`, values),
    imageUrl: getAbsoluteUrl(SEO_IMAGE_PATH),
    language,
    ogDescription: translate(language, `seo.pages.${seoKey}.ogDescription`, values),
    ogTitle: translate(language, `seo.pages.${seoKey}.ogTitle`, values),
    pageId,
    pagePath,
    robots: isIndexable && !isUnlistedPair ? 'index, follow' : 'noindex, follow',
    seoKey,
    siteName: SITE_NAME,
    title: translate(language, `seo.pages.${seoKey}.title`, values),
  };
}

/** The questions and answers of a page's FAQ block, or null for a page without one. */
function getFaqItems(language: AppLanguage, pagePath: string, seoKey: string) {
  const pair = getPagePair(pagePath);

  if (pair) {
    return getTimeDifferenceFaq(getPairTextContext(language, pair));
  }

  return FAQ_SCHEMA_KEYS[seoKey]?.map(({ title, text }) => ({
    title: translate(language, title),
    text: translate(language, text),
  })) ?? null;
}

export function getSeoJsonLd(language: AppLanguage, pagePath: string) {
  const metadata = getSeoMetadata(language, pagePath);
  const schemas: SeoJsonLdSchema[] = [
    {
      id: 'website',
      value: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: language,
        description: metadata.description,
      },
    },
    {
      id: 'software-application',
      value: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: SITE_NAME,
        applicationCategory: 'ProductivityApplication',
        operatingSystem: 'iOS, Android',
        url: SITE_URL,
        image: metadata.imageUrl,
        description: translate(language, 'seo.pages.home.description'),
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        downloadUrl: [
          APP_STORE_URL,
          GOOGLE_PLAY_URL,
        ],
      },
    },
  ];

  if (metadata.seoKey === 'home') {
    schemas.push({
      id: 'faq',
      value: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: translate(language, 'faq.free.title', { siteName: SITE_NAME }),
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${translate(language, 'faq.free.paragraph1', { siteName: SITE_NAME })} ${translate(language, 'faq.free.paragraph2')}`,
            },
          },
          {
            '@type': 'Question',
            name: translate(language, 'faq.offline.title'),
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${translate(language, 'faq.offline.paragraph1', { siteName: SITE_NAME })} ${translate(language, 'faq.offline.paragraph2')}`,
            },
          },
          {
            '@type': 'Question',
            name: translate(language, 'faq.account.title'),
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${translate(language, 'faq.account.paragraph1', { siteName: SITE_NAME })} ${translate(language, 'faq.account.paragraph2')}`,
            },
          },
          {
            '@type': 'Question',
            name: translate(language, 'faq.platforms.title'),
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${translate(language, 'faq.platforms.paragraph1', { siteName: SITE_NAME })} ${translate(language, 'faq.platforms.paragraph2')}`,
            },
          },
          {
            '@type': 'Question',
            name: translate(language, 'faq.notifications.title'),
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${translate(language, 'faq.notifications.paragraph1')} ${translate(language, 'faq.notifications.paragraph2', { siteName: SITE_NAME })}`,
            },
          },
        ],
      },
    });
  }

  // The free web tools themselves, apart from the mobile app described above.
  if (WEB_TOOL_SEO_KEYS.has(metadata.seoKey)) {
    schemas.push({
      id: 'web-application',
      value: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: metadata.ogTitle,
        url: metadata.canonicalUrl,
        description: metadata.description,
        inLanguage: language,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    });
  }

  const faqItems = getFaqItems(language, pagePath, metadata.seoKey);

  if (faqItems) {
    schemas.push({
      id: 'faq',
      value: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map(({ title, text }) => ({
          '@type': 'Question',
          name: title,
          acceptedAnswer: {
            '@type': 'Answer',
            text,
          },
        })),
      },
    });
  }

  return schemas;
}

export function getAlternateLinks(pagePath: string) {
  const canonicalPagePath = getCanonicalPagePath(pagePath);
  const links = SUPPORTED_LANGUAGES.flatMap((supportedLanguage) => (
    getHreflangs(supportedLanguage).map((hreflang) => ({
      href: getAbsoluteUrl(getCanonicalLanguagePath(supportedLanguage, canonicalPagePath)),
      hreflang,
    }))
  ));

  links.push({
    href: getAbsoluteUrl(getCanonicalLanguagePath('en', canonicalPagePath)),
    hreflang: 'x-default',
  });

  return links;
}

function meta(key: 'name' | 'property', value: string, content: string): HeadTag {
  return {
    name: 'meta',
    attributes: {
      [key]: value,
      content,
    },
  };
}

/** One city's line in an event's summary: "Madrid", "16:00 – 18:00", and "Thu" on another day. */
export type SharedEventRow = {
  name: string;
  time: string;
  otherDay: string | null;
};

/**
 * A shared event in words, for its link preview and its preview image: "Weekly sync", "Wed,
 * November 18" and the hours in every city, on the first city's date. Null for a query without an
 * event. It speaks the language of the link's author, when the link has one: whoever opens the
 * link still gets the page in their own.
 */
export function getSharedEventSummary(pageLanguage: AppLanguage, search: string) {
  const event = readGridEventUrlState(search);
  const firstCity = event?.cities[0];

  if (!event || !firstCity) {
    return null;
  }

  const linkLanguage = getEventLinkLanguage(search);
  const language = isSupportedLanguage(linkLanguage) ? linkLanguage : pageLanguage;
  const options = { locale: getIntlLocale(language), timeFormat: '24h' as const, referenceTimezone: firstCity.timezone };

  // The localized names of the other cities are in the browser's city data, not on the server.
  const getName = ({ customName, city, cityId }: StoredCity) => {
    const knownCityId = getCityIdByGeonameId(cityId);

    return customName || (knownCityId ? translate(language, `cityNames.${knownCityId}`) : city);
  };

  return {
    language,
    title: event.title || translate(language, 'sharedEvent.defaultTitle'),
    // The month in full: a preview has the room the planner's card has not.
    date: formatEventDate(event, options, 'long'),
    rows: event.cities.map((city): SharedEventRow => {
      const { time, otherDay } = getEventSummaryRow(event, getName(city), city.timezone, options);

      return { name: getName(city), time, otherDay };
    }),
  };
}

/**
 * What a link to a shared event shows in messengers: "Weekly sync · Wed, November 18", the hours in
 * every city, and the event drawn as a picture (see server/eventImage.ts). Null for a URL without
 * an event.
 */
function getSharedEventPreview(pageLanguage: AppLanguage, pagePath: string, search: string) {
  const pageId = getPageIdByPath(pagePath);
  const summary = pageId === 'meetingTimePlanner' || pageId === 'grid' ? getSharedEventSummary(pageLanguage, search) : null;

  if (!summary) {
    return null;
  }

  return {
    title: `${summary.title} · ${summary.date}`,
    description: summary.rows
      .map(({ name, time, otherDay }) => `${name} ${time}${otherDay ? ` (${otherDay})` : ''}`)
      .join(' · '),
    imageUrl: getAbsoluteUrl(`${EVENT_IMAGE_PATH}${getEventParams(search, '')}`),
  };
}

/**
 * Everything in <head> that depends on the page and the language, except <title> and <html lang>.
 * The 404 page gets only a description and "noindex": it has no canonical URL or translations.
 * `search` matters only for a shared meeting, which its link preview describes.
 */
export function getHeadTags(language: AppLanguage, pathname: string, search = ''): HeadTag[] {
  const pagePath = stripLanguageFromPathname(pathname);

  if (!getPageIdByPath(pagePath)) {
    return [
      meta('name', 'description', translate(language, 'seo.notFound.description')),
      meta('name', 'robots', 'noindex, follow'),
    ];
  }

  const preview = getSharedEventPreview(language, pagePath, search);
  const metadata = {
    ...getSeoMetadata(language, pagePath),
    ...(preview && { ogTitle: preview.title, ogDescription: preview.description, imageUrl: preview.imageUrl }),
  };
  // The preview's own URL, on the page it was opened on (the zen planner for a link): some apps share
  // og:url, which must keep the event.
  const ogUrl = preview
    ? `${getAbsoluteUrl(getCanonicalLanguagePath(language, pagePath))}${getEventParams(search, '')}`
    : metadata.canonicalUrl;
  // A meeting is a page of its own for link previews, not for search engines: Telegram builds the
  // preview from the canonical page, so it points to itself, and it stays out of the index.
  const canonicalUrl = preview ? ogUrl : metadata.canonicalUrl;
  const robots = preview ? 'noindex, follow' : metadata.robots;

  return [
    meta('name', 'description', metadata.description),
    meta('name', 'robots', robots),
    {
      name: 'link',
      attributes: {
        rel: 'canonical',
        href: canonicalUrl,
      },
    },
    meta('property', 'og:site_name', metadata.siteName),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:url', ogUrl),
    meta('property', 'og:title', metadata.ogTitle),
    meta('property', 'og:description', metadata.ogDescription),
    meta('property', 'og:image', metadata.imageUrl),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', metadata.ogTitle),
    meta('name', 'twitter:description', metadata.ogDescription),
    meta('name', 'twitter:image', metadata.imageUrl),
    ...getAlternateLinks(pagePath).map((link): HeadTag => ({
      name: 'link',
      attributes: {
        rel: 'alternate',
        hreflang: link.hreflang,
        href: link.href,
      },
    })),
    ...getSeoJsonLd(language, pagePath).map((schema): HeadTag => ({
      name: 'script',
      attributes: {
        type: 'application/ld+json',
        'data-seo-id': schema.id,
      },
      content: JSON.stringify(schema.value),
    })),
  ];
}
