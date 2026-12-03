/**
 * Tells the IndexNow search engines (Bing and those built on it, Yandex, Seznam, Naver) about the
 * website's new pages; Google does not take part (Search Console and the sitemap serve it).
 *
 *   npm run indexnow                   the pages of the live sitemap not sent before
 *   npm run indexnow -- --all          every page of the live sitemap, again
 *   npm run indexnow -- --dry-run      only lists what would be sent
 *   npm run indexnow -- <url> <url>    these pages, for a page that changed
 *
 * Run it after a deploy that adds pages. The pages sent are kept in submitted.txt, one per line:
 * commit it, so that the next run sends only what is new. IndexNow asks not to send pages again
 * that have not changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const SITE_URL = 'https://timecross.app';

/** The key, also served as public/{key}.txt: it proves the website is ours. Not a secret. */
export const INDEXNOW_KEY = '1949aa5a0962b0be29300e66ce30276d';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS_PER_REQUEST = 10_000;
const SUBMITTED_FILE = new URL('submitted.txt', import.meta.url);

/** What the IndexNow answers mean (https://www.indexnow.org/documentation). */
const RESPONSES = {
  200: 'accepted',
  202: 'accepted, the key is still to be checked',
  400: 'bad request',
  403: 'the key is not valid: is public/{key}.txt deployed?',
  422: 'some pages are not on the website or the key does not match',
  429: 'too many requests: try again later',
};

/** The page addresses of a sitemap. */
export function parseSitemap(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(([, url]) => url);
}

/** The pages not sent before, in the sitemap's order. */
export function getNewUrls(urls, submitted) {
  const sent = new Set(submitted);

  return urls.filter((url) => !sent.has(url));
}

/** The requests for these pages: IndexNow takes at most 10 000 in one. */
export function buildRequests(urls, { host = new URL(SITE_URL).host, key = INDEXNOW_KEY } = {}) {
  const requests = [];

  for (let start = 0; start < urls.length; start += MAX_URLS_PER_REQUEST) {
    requests.push({
      host,
      key,
      keyLocation: `https://${host}/${key}.txt`,
      urlList: urls.slice(start, start + MAX_URLS_PER_REQUEST),
    });
  }

  return requests;
}

/** submitted.txt as a list, sorted, without the same page twice. */
export function mergeSubmitted(submitted, urls) {
  return [...new Set([...submitted, ...urls])].sort();
}

function readSubmitted() {
  try {
    return readFileSync(SUBMITTED_FILE, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchText(url) {
  const response = await fetch(url).catch((error) => {
    throw new Error(`${url}: ${error instanceof Error ? error.message : String(error)}`);
  });

  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }

  return response.text();
}

async function main() {
  const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      all: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
    },
  });

  // Checked first: without the live key file, IndexNow answers 403 and drops the pages.
  const liveKey = (await fetchText(`${SITE_URL}/${INDEXNOW_KEY}.txt`)).trim();

  if (liveKey !== INDEXNOW_KEY) {
    throw new Error(`${SITE_URL}/${INDEXNOW_KEY}.txt does not hold the key`);
  }

  const submitted = readSubmitted();
  const sitemapUrls = positionals.length ? [] : parseSitemap(await fetchText(`${SITE_URL}/sitemap.xml`));
  let urls = positionals;

  if (!positionals.length) {
    urls = options.all ? sitemapUrls : getNewUrls(sitemapUrls, submitted);
  }

  if (!urls.length) {
    console.log('Nothing new to send.');
    return;
  }

  console.log(`${urls.length} page(s):\n${urls.map((url) => `  ${url}`).join('\n')}`);

  if (options['dry-run']) {
    return;
  }

  for (const body of buildRequests(urls)) {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    });
    const meaning = RESPONSES[response.status] ?? 'unexpected answer';

    if (response.status !== 200 && response.status !== 202) {
      throw new Error(`IndexNow: ${response.status}, ${meaning}`);
    }

    console.log(`IndexNow: ${response.status}, ${meaning}.`);
  }

  writeFileSync(SUBMITTED_FILE, `${mergeSubmitted(submitted, urls).join('\n')}\n`);
  console.log('submitted.txt updated: commit it.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
