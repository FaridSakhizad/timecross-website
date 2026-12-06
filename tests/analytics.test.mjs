import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { registerSourceLoader } from './support/sourceLoader.mjs';

const hooks = registerSourceLoader();

after(() => hooks.deregister());

const { createUuidV7, getCampaignProperties, getPageProperties, readAnalyticsOptOut } = await import('../src/analytics/analytics.ts');
const { getAppStoreUrl } = await import('../src/analytics/appStoreLinks.ts');
const { describeClientError } = await import('../src/analytics/errors.ts');
const { handleEventsRequest } = await import('../server/events.ts');
const { APP_STORE_URL, GOOGLE_PLAY_URL } = await import('../src/config.ts');

test('a visit id is a UUID v7 that starts with the time', () => {
  const id = createUuidV7(Date.UTC(2026, 10, 26), new Uint8Array(10).fill(255));

  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(parseInt(id.replace(/-/g, '').slice(0, 12), 16), Date.UTC(2026, 10, 26));
  assert.notEqual(createUuidV7(), createUuidV7());
});

test('an event names its page and leaves the query out of the address', () => {
  const location = { origin: 'https://timecross.app', host: 'timecross.app', pathname: '/ru/meeting-time-planner' };

  assert.deepEqual(getPageProperties(location), {
    page: 'meetingTimePlanner',
    $current_url: 'https://timecross.app/ru/meeting-time-planner',
    $host: 'timecross.app',
    $pathname: '/ru/meeting-time-planner',
  });
  assert.equal(getPageProperties({ ...location, pathname: '/en/no-such-page' }).page, 'notFound');
});

test('a Google Play link tells the store which button it was; App Store without a provider token stays plain', () => {
  const url = new URL(getAppStoreUrl('googlePlay', 'hero'));
  const referrer = new URLSearchParams(url.searchParams.get('referrer'));

  assert.ok(url.href.startsWith(GOOGLE_PLAY_URL));
  assert.deepEqual(Object.fromEntries(referrer), { utm_source: 'timecross.app', utm_medium: 'website', utm_campaign: 'hero' });
  assert.equal(getAppStoreUrl('appStore', 'hero'), APP_STORE_URL);
});

const event = {
  event: 'meeting_saved',
  distinct_id: createUuidV7(),
  timestamp: '2026-11-26T20:00:00.000Z',
  properties: { method: 'ics', $ip: '6.6.6.6' },
};

function post(body, headers = {}, method = 'POST') {
  return new Request('https://timecross.app/api/e', {
    method,
    headers,
    body: method === 'POST' ? body : undefined,
  });
}

test('an event goes on to PostHog with the project key and the country, never an IP', async () => {
  const sent = [];

  const fetchImpl = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response('{}');
  };

  // What Cloudflare adds to a request in a Worker.
  const fromCanada = Object.defineProperty(post(JSON.stringify(event), { 'cf-connecting-ip': '1.2.3.4' }), 'cf', { value: { country: 'CA' } });
  const response = await handleEventsRequest(fromCanada, { projectKey: 'phc_test', fetchImpl });

  assert.equal(response.status, 204);
  assert.equal(sent[0].url, 'https://eu.i.posthog.com/i/v0/e/');
  assert.deepEqual(sent[0].body, {
    ...event,
    api_key: 'phc_test',
    properties: { method: 'ics', $geoip_disable: true, $geoip_country_code: 'CA' },
  });

  // Without Cloudflare (tests, local runs), no country either.
  await handleEventsRequest(post(JSON.stringify(event)), { projectKey: 'phc_test', fetchImpl });
  assert.equal('$geoip_country_code' in sent[1].body.properties, false);
});

test('without a project key, a broken or a too long event, nothing goes on', async () => {
  let calls = 0;

  const fetchImpl = async () => {
    calls += 1;
    return new Response('{}');
  };

  const options = { projectKey: 'phc_test', fetchImpl };

  assert.equal((await handleEventsRequest(post(JSON.stringify(event)), { fetchImpl, projectKey: '' })).status, 204);
  assert.equal((await handleEventsRequest(post('{'), options)).status, 400);
  assert.equal((await handleEventsRequest(post(JSON.stringify({ ...event, event: 'Bad Name' })), options)).status, 400);
  assert.equal((await handleEventsRequest(post(JSON.stringify({ ...event, properties: [] })), options)).status, 400);
  assert.equal((await handleEventsRequest(post(JSON.stringify({ ...event, distinct_id: 'x'.repeat(65) })), options)).status, 400);
  assert.equal((await handleEventsRequest(post('x'.repeat(9000)), options)).status, 413);
  assert.equal((await handleEventsRequest(post('', {}, 'GET'), options)).status, 405);
  assert.equal(calls, 0);
});

test('PostHog out of reach does not fail the request', async () => {
  const fetchImpl = async () => {
    throw new Error('offline');
  };

  assert.equal((await handleEventsRequest(post(JSON.stringify(event)), { projectKey: 'phc_test', fetchImpl })).status, 204);
});

test('"?analytics=off" switches this browser off for good, "?analytics=on" back on', () => {
  const stored = new Map();
  const storage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: (key) => stored.delete(key),
  };

  assert.equal(readAnalyticsOptOut('', storage), false);
  assert.equal(readAnalyticsOptOut('?analytics=off', storage), true);
  // Later visits, without the parameter, stay off.
  assert.equal(readAnalyticsOptOut('?at=2026-11-30', storage), true);
  assert.equal(readAnalyticsOptOut('?analytics=on', storage), false);
  assert.equal(readAnalyticsOptOut('', storage), false);
  assert.equal(stored.size, 0);

  // Without storage, only the page that asked.
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };

  assert.equal(readAnalyticsOptOut('?analytics=off', blocked), true);
  assert.equal(readAnalyticsOptOut('', blocked), false);
});

test('a visit keeps the campaign of the address it opened, and nothing else from the query', () => {
  assert.deepEqual(getCampaignProperties('?utm_source=reddit&utm_medium=post&utm_campaign=launch&e=abc&t=Secret'), {
    utm_source: 'reddit',
    utm_medium: 'post',
    utm_campaign: 'launch',
  });
  // Product Hunt adds its own tag to the links it shows.
  assert.deepEqual(getCampaignProperties('?ref=producthunt'), { ref: 'producthunt' });
  assert.deepEqual(getCampaignProperties(''), {});
});

test('an error in the browser says what failed and where, never the text of a link', () => {
  const origin = 'https://timecross.app';
  const error = new TypeError('Cannot read properties of undefined (reading "start") at https://timecross.app/en/grid?e=le42.2&t=Secret+call');

  assert.deepEqual(describeClientError({ kind: 'error', error, source: `${origin}/assets/index-abc.js?v=1`, line: 12, column: 34 }, origin), {
    kind: 'error',
    name: 'TypeError',
    message: 'Cannot read properties of undefined (reading "start") at /en/grid',
    source: '/assets/index-abc.js',
    line: 12,
    column: 34,
  });
  // A rejected promise with a plain value.
  assert.equal(describeClientError({ kind: 'rejection', error: 'timeout' }, origin).message, 'timeout');
  // Long messages are cut.
  assert.equal(describeClientError({ kind: 'error', error: new Error('x'.repeat(500)) }, origin).message.length, 200);
  // Not ours, or nothing to tell.
  assert.equal(describeClientError({ kind: 'error', message: 'boom', source: 'chrome-extension://abc/content.js' }, origin), null);
  assert.equal(describeClientError({ kind: 'error', message: 'Script error.' }, origin), null);
});
