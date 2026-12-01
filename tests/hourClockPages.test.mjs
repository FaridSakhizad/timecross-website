import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { registerSourceLoader } from './support/sourceLoader.mjs';

const hooks = registerSourceLoader();

after(() => hooks.deregister());

const {
  HOUR_PAGE_TIMES,
  getHourPageOfHour,
  getHourPagePath,
  getHourPageSlug,
  getHourPageTime,
  getNeighbourHourPages,
} = await import('../src/hourClockPages.ts');
const { getPageIdByPath, getPagePaths } = await import('../src/routes.ts');
const { getHeadTags, getPageTitle } = await import('../src/seoMetadata.ts');
const { loadDictionary } = await import('../src/i18n/dictionaries.ts');
const { getSitemapUrls } = await import('../server/sitemap.ts');
const { default: worker } = await import('../server/index.ts');

await Promise.all(['pt-BR', 'ru', 'es', 'de'].map(loadDictionary));

test('a time has a short slug and a path, and only listed times have a page', () => {
  assert.equal(getHourPageSlug('17:00'), '17');
  assert.equal(getHourPageSlug('00:00'), '00');
  assert.equal(getHourPagePath('17:00'), '/24-hour-clock/17');
  assert.equal(getHourPageTime('17'), '17:00');
  assert.equal(getHourPageTime('04'), null);
  assert.equal(getHourPageTime('4'), null);

  assert.equal(getPageIdByPath('/24-hour-clock/17'), 'hourClockTime');
  assert.equal(getPageIdByPath('/24-hour-clock'), 'hourClock');
  assert.equal(getPageIdByPath('/24-hour-clock/04'), null);
  assert.deepEqual(getPagePaths('hourClockTime'), HOUR_PAGE_TIMES.map(getHourPagePath));
});

test('the times are in the order of the day, linked to their neighbours and to the rows of the table', () => {
  assert.deepEqual([...HOUR_PAGE_TIMES].sort(), [...HOUR_PAGE_TIMES]);
  assert.deepEqual(getNeighbourHourPages('17:00'), { previous: '16:00', next: '18:00' });
  assert.deepEqual(getNeighbourHourPages('00:00'), { previous: null, next: '12:00' });
  assert.deepEqual(getNeighbourHourPages('23:00'), { previous: '22:00', next: null });
  assert.equal(getHourPageOfHour(22), '22:00');
  assert.equal(getHourPageOfHour(4), null);
});

test('every time page is in the sitemap, in every language', () => {
  const urls = getSitemapUrls();

  assert.ok(urls.includes('https://timecross.app/pt-br/24-hour-clock/17'));
  assert.ok(urls.includes('https://timecross.app/ru/24-hour-clock/22'));
  assert.ok(!urls.some((url) => url.endsWith('/24-hour-clock/04')));
});

test('a time page asks the question people search for and answers it in its title and description', () => {
  assert.equal(getPageTitle('pt-BR', '/pt-br/24-hour-clock/17'), '5 horas da tarde é que horas? 17:00 (5:00 PM) — TimeCross');
  assert.equal(getPageTitle('ru', '/ru/24-hour-clock/22'), '10 часов вечера — это сколько? 22:00 в 24-часовом формате — TimeCross');
  assert.equal(getPageTitle('es', '/es/24-hour-clock/00'), '¿Qué hora son las 00 horas? Medianoche (12:00 a. m.) — TimeCross');

  const tags = getHeadTags('de', '/de/24-hour-clock/23');
  const content = (key) => tags.find((tag) => tag.attributes.name === key || tag.attributes.property === key)?.attributes.content;

  assert.match(content('description'), /^11 Uhr nachts ist 23:00 Uhr|^.+ ist 23:00 Uhr im 24-Stunden-Format/);
  assert.equal(content('og:url'), 'https://timecross.app/de/24-hour-clock/23');
  assert.equal(tags.find((tag) => tag.attributes.rel === 'canonical').attributes.href, 'https://timecross.app/de/24-hour-clock/23');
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

test('the server renders a time page with its question, its time in the converter and its row marked; other times are 404', async () => {
  const response = await render('/pt-br/24-hour-clock/17');
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /<h1 class="hourClockHero-title">17 horas é que horas\? 5 horas da tarde \(5:00 PM\)<\/h1>/);
  assert.match(html, /value="17:00"/);
  assert.match(html, /value="5:00 PM"/);
  assert.match(html, /class="hourClockTable-row isChosen" id="17"/);
  // Its neighbours, and the rows of other times with a page, link to them.
  assert.match(html, /href="\/pt-br\/24-hour-clock\/16"/);
  assert.match(html, /href="\/pt-br\/24-hour-clock\/18"/);
  assert.match(html, /class="hourClockTable-link" href="\/pt-br\/24-hour-clock\/22"/);
  assert.ok(!html.includes('class="hourClockTable-link" href="/pt-br/24-hour-clock/17"'));

  assert.equal((await render('/pt-br/24-hour-clock/04')).status, 404);
});
