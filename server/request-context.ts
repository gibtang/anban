/**
 * Per-request ambient state for the Hono worker: what the Next runtime
 * normally provides implicitly (request headers/URL, route params, after()
 * callbacks). Route modules, page components and lib code run unmodified;
 * the next/* shims read from here.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export type RequestContext = {
  headers: Headers;
  url: URL;
  /** Path params for the matched route (e.g. { id } for /boards/[id]). */
  params: Record<string, string>;
  /** after() callbacks, started post-response by the route dispatcher. */
  deferFns: Array<() => unknown>;
  defer(fn: () => unknown): void;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function requestContext(): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) {
    throw new Error("no request context: called outside the Hono request scope");
  }
  return ctx;
}

/** Best-effort context for renderers that legitimately run outside a request
 * (module init, direct component tests): undefined instead of throwing. */
export function requestContextOrNull(): RequestContext | undefined {
  return storage.getStore();
}

export function createRequestContext(
  headers: Headers,
  url: URL,
  params: Record<string, string> = {},
): RequestContext {
  const ctx: RequestContext = {
    headers,
    url,
    params,
    deferFns: [],
    defer(fn) {
      ctx.deferFns.push(fn as () => unknown);
    },
  };
  return ctx;
}
