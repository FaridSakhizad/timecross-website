import { trackEvent } from './analytics.ts';
import type { ClientErrorKind } from './events.ts';

/**
 * Errors in the visitor's browser, sent as `client_error` events: without them, a page broken for
 * someone would only show as a visitor who left. An error says what failed and where in our code,
 * never what the visitor typed: addresses in it lose their query, which may hold an event's title.
 */

/** At most this many errors per page load: a broken loop must not flood the analytics. */
const MAX_ERRORS_PER_PAGE = 5;
const MAX_MESSAGE_LENGTH = 200;

/** Scripts that are not ours: browser extensions, and cross-origin scripts the browser hides. */
const FOREIGN_SOURCE = /^(?:chrome|moz|safari(?:-web)?)-extension:/;
const HIDDEN_MESSAGE = /^Script error\.?$/;

const reported = new Set<string>();

type ErrorDetails = {
  kind: ClientErrorKind;
  error?: unknown;
  message?: string;
  source?: string;
  line?: number;
  column?: number;
};

/** A URL without its query and hash, and without our own origin: "/assets/index-abc.js". */
function cleanUrl(url: string, origin: string) {
  const bare = url.replace(/[?#].*$/, '');

  return bare.startsWith(origin) ? bare.slice(origin.length) || '/' : bare;
}

/**
 * What a `client_error` event says about an error, or null for one that is not ours or tells
 * nothing. Exported for the tests.
 */
export function describeClientError(details: ErrorDetails, origin: string) {
  const { error } = details;
  const name = error instanceof Error ? error.name : 'Error';
  const rawMessage = error instanceof Error ? error.message : details.message ?? String(error);
  const source = details.source ? cleanUrl(details.source, origin) : '';

  if (FOREIGN_SOURCE.test(source) || HIDDEN_MESSAGE.test(rawMessage)) {
    return null;
  }

  // Addresses in the message keep their path only.
  const message = rawMessage
    .replace(/(https?:\/\/[^\s'"()]+)/g, (url) => cleanUrl(url, origin))
    .slice(0, MAX_MESSAGE_LENGTH);

  return {
    kind: details.kind,
    name,
    message,
    source,
    line: details.line ?? 0,
    column: details.column ?? 0,
  };
}

/** Sends an error once per page load, up to the limit. */
export function reportClientError(details: ErrorDetails) {
  const description = describeClientError(details, window.location.origin);

  if (!description || reported.size >= MAX_ERRORS_PER_PAGE) {
    return;
  }

  const key = `${description.kind}:${description.message}:${description.source}:${description.line}`;

  if (reported.has(key)) {
    return;
  }

  reported.add(key);
  trackEvent('client_error', description);
}

/** Listens for the errors nothing else caught, for the life of the page. */
export function listenForClientErrors() {
  window.addEventListener('error', (event) => {
    reportClientError({
      kind: 'error',
      error: event.error,
      message: event.message,
      source: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError({
      kind: 'rejection',
      error: event.reason,
    });
  });
}
