/**
 * Minimal Workers runtime types for the bindings in worker-configuration.d.ts.
 *
 * That file is generated with `wrangler types --include-runtime=false` (npm run cf-typegen):
 * the full runtime types redeclare DOM globals such as Element and Response, and the Worker
 * also compiles the React app for SSR, which needs the real DOM types. Only what the Worker
 * calls is declared here; add members when you start using more of a binding.
 */

/** `send_email` binding. https://developers.cloudflare.com/email-routing/email-workers/send-email-workers/ */
interface SendEmail {
  send(message: {
    to: string;
    from: { email: string; name: string };
    replyTo?: { email: string; name: string };
    subject: string;
    text: string;
  }): Promise<{ messageId?: string }>;
}

/** `ratelimits` binding. https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ */
interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** What Cloudflare tells about a request (`request.cf`); only what the Worker reads. */
interface Request {
  readonly cf?: {
    /** The visitor's country, ISO 3166-1 alpha-2, from their IP. */
    country?: string;
  };
}

/** The Worker's context: work that may finish after the response is sent. */
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** Cloudflare's cache of the location that runs the Worker: `caches.default`. */
interface CacheStorage {
  readonly default: Cache;
}

/** `assets` binding. */
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

/** A WebAssembly file imported by the Worker: compiled when the Worker is deployed, not at run time. */
declare module '*.wasm' {
  const module: WebAssembly.Module;

  export default module;
}

/** A ".bin" file imported by the Worker: its bytes as they are. */
declare module '*.bin' {
  const data: ArrayBuffer;

  export default data;
}
