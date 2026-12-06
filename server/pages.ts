/**
 * Page requests: language redirects, then the server-rendered page (status 404 for a URL that is
 * not a page) or the static asset.
 */
import { loadDictionary } from '../src/i18n/dictionaries';
import {
  getCanonicalLanguagePath,
  getLanguageFromAcceptLanguage,
  getLanguageFromPathname,
  isLocalizedPagePath,
  stripLanguageFromPathname,
} from '../src/i18n/languageRouting';
import { getMovedPagePath, MEETING_LINK_PATH, PAGES } from '../src/routes';
import {
  getHeadTags,
  getPageTitle,
  type HeadTag,
} from '../src/seoMetadata';
import type { AppLanguage } from '../src/settings';

import { BUILD_ID } from './buildId';
import { render } from './entry-server';

const IS_DEV = import.meta.env.DEV;

/**
 * How long a rendered page is kept in the cache of the Cloudflare location: rendering is the
 * Worker's heaviest work and stays within its CPU limit only most of the time. Its key changes with
 * the build and the day (see getPageCacheKey), so a page is never older than either.
 */
const PAGE_CACHE_TTL_SECONDS = 24 * 60 * 60;

/**
 * A request for a page: GET or HEAD of a path without a file extension, whatever the Accept
 * header says (link previews and some crawlers ask for any type). Files have an extension.
 * In development only browser navigations: Vite serves its own modules at paths like /@vite/client.
 */
function isPageRequest(request: Request, url: URL) {
  if ((request.method !== 'GET' && request.method !== 'HEAD') || url.pathname.includes('.')) {
    return false;
  }

  return !IS_DEV || (request.headers.get('accept')?.includes('text/html') ?? false);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPreferredLanguage(request: Request): AppLanguage {
  return getLanguageFromAcceptLanguage(request.headers.get('accept-language'));
}

/**
 * A redirect to the same page at `pathname`; the query is kept (shared planner and converter links).
 * Temporary by default: most redirects depend on the visitor's language.
 */
function redirectTo(url: URL, pathname: string, status: 301 | 302 = 302) {
  const location = new URL(pathname, url);

  location.search = url.search;

  return Response.redirect(location, status);
}

function getRedirectResponse(request: Request, url: URL) {
  if (!isPageRequest(request, url)) {
    return null;
  }

  const [firstPathPart] = url.pathname.split('/').filter(Boolean);
  const routeLanguage = getLanguageFromPathname(url.pathname);
  const pagePath = stripLanguageFromPathname(url.pathname);

  // The old prefix of Ukrainian.
  if (firstPathPart === 'uk') {
    return redirectTo(url, getCanonicalLanguagePath(routeLanguage ?? 'en', pagePath));
  }

  // A link to an event: the zen planner, with only the grid and the event's card, in the visitor's
  // language, or in the link's own if it has one.
  if (pagePath === MEETING_LINK_PATH) {
    return redirectTo(url, getCanonicalLanguagePath(routeLanguage ?? getPreferredLanguage(request), PAGES.grid.path));
  }

  // A page that moved for good: a reversed city pair.
  const movedPagePath = getMovedPagePath(pagePath);

  if (movedPagePath) {
    return routeLanguage
      ? redirectTo(url, getCanonicalLanguagePath(routeLanguage, movedPagePath), 301)
      : redirectTo(url, getCanonicalLanguagePath(getPreferredLanguage(request), movedPagePath));
  }

  // A page without a language: the same page in the visitor's language.
  if (!routeLanguage && isLocalizedPagePath(url.pathname)) {
    return redirectTo(url, getCanonicalLanguagePath(getPreferredLanguage(request), pagePath));
  }

  return null;
}

function renderHeadTag({ name, attributes, content }: HeadTag) {
  const renderedAttributes = Object.entries({ ...attributes, 'data-managed-seo': 'true' })
    .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
    .join(' ');

  if (name === 'script') {
    // "</script>" inside JSON would end the script early.
    return `<script ${renderedAttributes}>${(content ?? '').replace(/</g, '\\u003c')}</script>`;
  }

  return `<${name} ${renderedAttributes} />`;
}

function injectSsrHtml(template: string, appHtml: string, language: AppLanguage, url: URL) {
  const title = getPageTitle(language, url.pathname);
  const managedHead = getHeadTags(language, url.pathname, url.search)
    .map(renderHeadTag)
    .join('\n    ');

  // Replacements are passed as functions: in a replacement string "$&", "$'" and similar
  // sequences are special, and the rendered HTML may contain them.
  return template
    .replace(/<html([^>]*)lang="[^"]*"([^>]*)>/, (_match, before: string, after: string) => (
      `<html${before}lang="${language}"${after}>`
    ))
    .replace(/<title>.*?<\/title>/s, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `    ${managedHead}\n</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${appHtml}</div>`);
}

async function serveSsrPage(request: Request, env: Env, url: URL) {
  const language = getLanguageFromPathname(url.pathname) ?? getPreferredLanguage(request);

  // Translations other than English are separate chunks; SSR renders synchronously, so load first.
  await loadDictionary(language);

  // A plain GET: the browser's conditional headers (If-None-Match) describe this page, not
  // index.html, and must not turn into a 304 for the template.
  const templateResponse = await env.ASSETS.fetch(new Request(new URL('/', url)));

  if (!templateResponse.ok) {
    return templateResponse;
  }

  const template = await templateResponse.text();
  const appHtml = render(`${url.pathname}${url.search}`, language);
  const html = injectSsrHtml(template, appHtml, language, url);
  const headers = new Headers(templateResponse.headers);

  // The validators of index.html do not describe this page: the same ETag on every page would let
  // browsers keep stale HTML after a deploy that changes only the Worker or the translations.
  headers.delete('etag');
  headers.delete('last-modified');
  headers.delete('content-length');
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-cache');

  return new Response(html, {
    headers,
    // A URL that is not a page renders the 404 page (see App.tsx) with a real 404 status.
    status: isLocalizedPagePath(url.pathname) ? 200 : 404,
  });
}

/**
 * The cached copy of a page: by its path, the build (new markup) and the day (the dates some pages
 * show). Pages with a query are not cached: a meeting, a converted time, a planner state.
 */
function getPageCacheKey(url: URL) {
  const key = new URL(url.pathname, url);

  key.searchParams.set('build', BUILD_ID);
  key.searchParams.set('day', new Date().toISOString().slice(0, 10));

  return new Request(key);
}

/** The response as the browser gets it: checked again on every visit, whatever the cache holds. */
function toPageResponse(response: Response, cacheStatus: 'hit' | 'miss' | 'bypass') {
  const headers = new Headers(response.headers);

  headers.set('cache-control', 'no-cache');
  headers.set('x-page-cache', cacheStatus);

  return new Response(response.body, {
    headers,
    status: response.status,
  });
}

/** A page from the cache when it is there, rendered and kept for the next visitor when it is not. */
async function servePage(request: Request, env: Env, url: URL, ctx?: ExecutionContext) {
  // Without Cloudflare's cache (tests), a page with a query, or one without its language in the path.
  if (typeof caches === 'undefined' || !ctx || url.search || !getLanguageFromPathname(url.pathname)) {
    return toPageResponse(await serveSsrPage(request, env, url), 'bypass');
  }

  const cache = caches.default;
  const key = getPageCacheKey(url);
  const cached = await cache.match(key);

  if (cached) {
    return toPageResponse(cached, 'hit');
  }

  const response = await serveSsrPage(request, env, url);

  if (response.status === 200) {
    const copy = new Response(response.clone().body, response);

    copy.headers.set('cache-control', `public, max-age=${PAGE_CACHE_TTL_SECONDS}`);
    ctx.waitUntil(cache.put(key, copy));
  }

  return toPageResponse(response, 'miss');
}

export async function handlePageRequest(request: Request, env: Env, url: URL, ctx?: ExecutionContext) {
  const redirectResponse = getRedirectResponse(request, url);

  if (redirectResponse) {
    return redirectResponse;
  }

  // In development Vite serves index.html and renders the app in the browser.
  if (IS_DEV && isPageRequest(request, url)) {
    return env.ASSETS.fetch(new Request(new URL('/', url)));
  }

  if (isPageRequest(request, url)) {
    const response = await servePage(request, env, url, ctx);

    return request.method === 'HEAD' ? new Response(null, response) : response;
  }

  return env.ASSETS.fetch(request);
}
