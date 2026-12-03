import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  INDEXNOW_KEY,
  buildRequests,
  getNewUrls,
  mergeSubmitted,
  parseSitemap,
} from '../scripts/indexnow/indexnow.mjs';

test('the key file the search engines check holds the script\'s key', () => {
  assert.equal(readFileSync(new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8').trim(), INDEXNOW_KEY);
  assert.match(INDEXNOW_KEY, /^[a-zA-Z0-9-]{8,128}$/);
});

test('the pages of the sitemap not sent before are the ones to send', () => {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>https://timecross.app/en</loc></url>',
    '  <url><loc> https://timecross.app/pt-br/24-hour-clock/17 </loc></url>',
    '</urlset>',
  ].join('\n');
  const urls = parseSitemap(xml);

  assert.deepEqual(urls, ['https://timecross.app/en', 'https://timecross.app/pt-br/24-hour-clock/17']);
  assert.deepEqual(getNewUrls(urls, ['https://timecross.app/en']), ['https://timecross.app/pt-br/24-hour-clock/17']);
  assert.deepEqual(getNewUrls(urls, urls), []);
  assert.deepEqual(mergeSubmitted(['https://timecross.app/ru'], urls), [
    'https://timecross.app/en',
    'https://timecross.app/pt-br/24-hour-clock/17',
    'https://timecross.app/ru',
  ]);
});

test('a request names the host and the key file, with at most 10 000 pages', () => {
  const urls = Array.from({ length: 10_001 }, (_, index) => `https://timecross.app/p${index}`);
  const requests = buildRequests(urls);

  assert.equal(requests.length, 2);
  assert.deepEqual(Object.keys(requests[0]), ['host', 'key', 'keyLocation', 'urlList']);
  assert.equal(requests[0].host, 'timecross.app');
  assert.equal(requests[0].keyLocation, `https://timecross.app/${INDEXNOW_KEY}.txt`);
  assert.equal(requests[0].urlList.length, 10_000);
  assert.deepEqual(requests[1].urlList, ['https://timecross.app/p10000']);
});
