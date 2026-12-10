/**
 * GET /og/event.jpg?e=…&t=…&l=…&c=…: the picture of a shared event for its link preview (see
 * eventImage.ts), with the event's own query. Each picture is drawn once and kept in Cloudflare's
 * cache, as long as the build that drew it is the deployed one.
 */
import jpegWasm from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm';
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';

import { getEventLinkLanguage } from '../src/components/TimelineGrid/shared/eventUrlState';
import { SEO_IMAGE_PATH } from '../src/config';
import { loadDictionary } from '../src/i18n/dictionaries';
import { getSharedEventSummary } from '../src/seoMetadata';
import { isSupportedLanguage } from '../src/settings';

import { BUILD_ID } from './buildId';
import { renderEventImage, type EventImageResources } from './eventImage';
// Inter (SIL Open Font License, see fonts/LICENSE.txt), cut down to Latin, Greek and Cyrillic.
// ".bin": the Worker gets the files as they are, as ArrayBuffers.
import interBold from './fonts/inter-bold.bin';
import interRegular from './fonts/inter-regular.bin';
import interSemiBold from './fonts/inter-semibold.bin';

/** A week: a picture changes only with its query, or with a new build (part of the cache key). */
const IMAGE_CACHE_TTL_SECONDS = 604800;

const RESOURCES: EventImageResources = {
  resvgWasm,
  jpegWasm,
  fonts: [
    { weight: 400, data: interRegular },
    { weight: 600, data: interSemiBold },
    { weight: 700, data: interBold },
  ],
};

function getImageCacheKey(url: URL) {
  const key = new URL(url);

  key.searchParams.set('build', BUILD_ID);

  return new Request(key.toString());
}

export async function handleEventImageRequest(url: URL, ctx?: ExecutionContext) {
  // The language of the link's author, when the link has one ("l="); otherwise English. Its texts
  // (city names, the default title) load on demand, as for a page.
  const linkLanguage = getEventLinkLanguage(url.search);

  if (isSupportedLanguage(linkLanguage)) {
    await loadDictionary(linkLanguage);
  }

  const summary = getSharedEventSummary('en', url.search);

  // Not an event: the site's own picture.
  if (!summary) {
    return Response.redirect(new URL(SEO_IMAGE_PATH, url).toString(), 302);
  }

  // Not in a local run: a picture changed in the code must show at once, not from the cache.
  const cache = import.meta.env.DEV || typeof caches === 'undefined' || !ctx ? null : caches.default;
  const key = getImageCacheKey(url);
  const cached = await cache?.match(key);

  if (cached) {
    return cached;
  }

  const image = await renderEventImage(summary, RESOURCES);
  const response = new Response(image, {
    headers: {
      'content-type': 'image/jpeg',
      'cache-control': `public, max-age=${IMAGE_CACHE_TTL_SECONDS}`,
    },
  });

  if (cache && ctx) {
    ctx.waitUntil(cache.put(key, response.clone()));
  }

  return response;
}
