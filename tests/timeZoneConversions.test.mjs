import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { registerSourceLoader } from './support/sourceLoader.mjs';

const hooks = registerSourceLoader();

after(() => hooks.deregister());

const {
  ZONE_CONVERSIONS,
  formatUtcOffset,
  getZoneAbbreviation,
  getZoneConversion,
  getZoneConversions,
} = await import('../src/timeZoneConversions.ts');
const { getPageIdByPath, getPagePaths } = await import('../src/routes.ts');
const { getHeadTags, getPageTitle } = await import('../src/seoMetadata.ts');
const { loadDictionary } = await import('../src/i18n/dictionaries.ts');
const { getSitemapUrls } = await import('../server/sitemap.ts');
const { default: worker } = await import('../server/index.ts');

await Promise.all(['ru', 'es'].map(loadDictionary));

const winter = new Date('2026-01-15T12:00:00Z');
const summer = new Date('2026-07-15T12:00:00Z');

test('a conversion is two zones in its slug; listed ones are indexed, any other two zones have a page too', () => {
  const conversions = getZoneConversions();

  assert.equal(conversions.length, ZONE_CONVERSIONS.filter((conversion) => conversion.enabled).length);
  assert.deepEqual(getZoneConversion('est-to-pst'), { slug: 'est-to-pst', zones: ['est', 'pst'], isListed: true });
  // Both directions are searched: the reverse is a page of its own, not a redirect.
  assert.equal(getZoneConversion('pst-to-est')?.isListed, true);
  assert.deepEqual(getZoneConversion('jst-to-brt'), { slug: 'jst-to-brt', zones: ['jst', 'brt'], isListed: false });
  assert.equal(getZoneConversion('est-to-est'), null);
  assert.equal(getZoneConversion('est-to-mars'), null);
  assert.equal(getZoneConversion('est-pst'), null);
  assert.equal(getZoneConversion('est-to-pst-to-utc'), null);

  assert.equal(getPageIdByPath('/time-zone-converter/est-to-pst'), 'zoneConversion');
  assert.equal(getPageIdByPath('/time-zone-converter'), 'timeZoneConverter');
  assert.equal(getPageIdByPath('/time-zone-converter/est-to-mars'), null);
  assert.ok(getPagePaths('zoneConversion').includes('/time-zone-converter/utc-to-ist'));
});

test('a zone goes by its daylight saving name in summer, in either hemisphere, and shows its offset', () => {
  assert.equal(getZoneAbbreviation('est', winter), 'EST');
  assert.equal(getZoneAbbreviation('est', summer), 'EDT');
  assert.equal(getZoneAbbreviation('cet', summer), 'CEST');
  // Sydney's summer is in January.
  assert.equal(getZoneAbbreviation('aest', winter), 'AEDT');
  assert.equal(getZoneAbbreviation('aest', summer), 'AEST');
  assert.equal(getZoneAbbreviation('ist', summer), 'IST');

  assert.equal(formatUtcOffset('est', winter), 'UTC−5');
  assert.equal(formatUtcOffset('est', summer), 'UTC−4');
  assert.equal(formatUtcOffset('ist', winter), 'UTC+5:30');
  assert.equal(formatUtcOffset('utc', winter), 'UTC');
});

test('a listed conversion is in the sitemap and the index, an unlisted one only for people', () => {
  const urls = getSitemapUrls();
  const robots = (pathname) => getHeadTags('en', pathname).find((tag) => tag.attributes.name === 'robots').attributes.content;

  assert.ok(urls.includes('https://timecross.app/en/time-zone-converter/est-to-pst'));
  assert.ok(urls.includes('https://timecross.app/es/time-zone-converter/utc-to-ist'));
  assert.ok(!urls.some((url) => url.endsWith('/time-zone-converter/jst-to-brt')));
  assert.equal(robots('/en/time-zone-converter/est-to-pst'), 'index, follow');
  assert.equal(robots('/en/time-zone-converter/jst-to-brt'), 'noindex, follow');
});

test('a conversion\'s title and description name both zones and answer with the difference', () => {
  assert.equal(getPageTitle('en', '/en/time-zone-converter/est-to-pst'), 'EST to PST: convert US Eastern Time to US Pacific Time — TimeCross');
  assert.equal(getPageTitle('ru', '/ru/time-zone-converter/utc-to-ist'), 'UTC в IST: перевод времени — TimeCross');

  const description = getHeadTags('en', '/en/time-zone-converter/est-to-pst').find((tag) => tag.attributes.name === 'description').attributes.content;

  assert.match(description, /^EST is 3 hours ahead of PST\. Convert any time from EST to PST/);
});

function render(path) {
  const env = {
    ASSETS: {
      async fetch(request) {
        return new URL(request.url).pathname === '/'
          ? new Response('<html lang="en"><head><title></title></head><body><div id="root"></div></body></html>', { headers: { 'content-type': 'text/html' } })
          : new Response('asset');
      },
    },
  };

  return worker.fetch(new Request(`https://timecross.app${path}`, { headers: { accept: 'text/html' } }), env);
}

test('the server renders a conversion with its zones to choose, the converter field and every hour', async () => {
  const response = await render('/en/time-zone-converter/est-to-pst');
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /<h1 class="timeDifferenceHero-title">EST to PST converter<\/h1>/);
  assert.match(html, /aria-label="From time zone">[\s\S]*?<option value="est" selected="">EST \(US Eastern Time\)<\/option>/);
  assert.match(html, /aria-label="Time in EST" value="09:00"/);
  // A row for every hour of the day.
  assert.equal((html.match(/<tr><th scope="row">/g) ?? []).length, 24);

  const converter = await (await render('/en/time-zone-converter')).text();

  assert.match(converter, /href="\/en\/time-zone-converter\/est-to-pst">EST to PST<\/a>/);
  assert.equal((await render('/en/time-zone-converter/est-to-mars')).status, 404);
});
