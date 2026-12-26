import { requestContext, requestContextOrNull } from "../request-context";

/**
 * next/server replacement for the Hono worker bundle. Anban's API route
 * modules are imported unmodified, so this shim reproduces exactly the
 * surface they use: NextRequest (nextUrl, cookies), NextResponse
 * (json/redirect/rewrite/next + cookies), and the inert helpers. The
 * middleware-protocol headers (x-middleware-next / x-middleware-rewrite)
 * mirror what the real next/server emits, so proxy.ts runs verbatim both in
 * the worker (this shim) and under bun tests (the real package).
 */
type CookieOptions = {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string | boolean;
  maxAge?: number;
  path?: string;
  domain?: string;
};

function setCookieHeader(name: string, value: string, options: CookieOptions = {}): string {
  const parts = [`${name}=${value}`];
  if (options.path !== undefined) parts.push(`Path=${options.path}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.domain !== undefined) parts.push(`Domain=${options.domain}`);
  if (options.secure) parts.push("Secure");
  if (options.httpOnly) parts.push("HttpOnly");
  if (typeof options.sameSite === "string") parts.push(`SameSite=${options.sameSite}`);
  else if (options.sameSite === true) parts.push("SameSite=Strict");
  return parts.join("; ");
}

function parseCookies(header: string | null): Array<{ name: string; value: string }> {
  if (!header) return [];
  return header
    .split(";")
    .map((part) => {
      const eq = part.indexOf("=");
      return eq === -1 ? null : { name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() };
    })
    .filter((c): c is { name: string; value: string } => c !== null);
}

// Origin of the request currently being served, set by the worker so
// NextResponse.redirect can emit baseline-matching relative Location
// headers for same-origin redirects. Null outside a request (tests that
// call proxy() directly keep absolute cross-host redirect URLs).
let currentRequestOrigin: string | null = null;

export function setRedirectOrigin(origin: string | null): void {
  currentRequestOrigin = origin;
}

export class NextRequest extends Request {
  #url: URL;
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init);
    this.#url = new URL(this.url);
  }
  get nextUrl(): URL & { searchParams: URLSearchParams; pathname: string; clone(): URL } {
    return Object.assign(this.#url, { clone: () => new URL(this.#url.toString()) });
  }
  get cookies(): {
    get(name: string): { name: string; value: string } | undefined;
    getAll(): Array<{ name: string; value: string }>;
  } {
    const all = parseCookies(this.headers.get("cookie"));
    return {
      get(name: string) {
        return all.find((c) => c.name === name);
      },
      getAll() {
        return all;
      },
    };
  }
}

type ResponseInit = { status?: number; headers?: HeadersInit };

export class NextResponse extends Response {
  #cookies: {
    set(name: string, value: string, options?: CookieOptions): void;
    get(name: string): { name: string; value: string } | undefined;
    getAll(): Array<{ name: string; value: string }>;
  };

  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init);
    const headers = this.headers;
    this.#cookies = {
      set(name: string, value: string, options?: CookieOptions): void {
        headers.append("set-cookie", setCookieHeader(name, value, options));
      },
      get(name: string) {
        return parseCookies(headers.get("cookie")).find((c) => c.name === name);
      },
      getAll() {
        return parseCookies(headers.get("cookie"));
      },
    };
  }

  get cookies() {
    return this.#cookies;
  }

  static json(body: unknown, init: ResponseInit = {}): NextResponse {
    const headers = new Headers(init.headers);
    headers.set("content-type", "application/json");
    return new NextResponse(JSON.stringify(body), { status: init.status ?? 200, headers });
  }

  static redirect(url: string | URL, statusOrInit: number | ResponseInit = 307): NextResponse {
    const status = typeof statusOrInit === "number" ? statusOrInit : (statusOrInit.status ?? 307);
    const headers = new Headers(typeof statusOrInit === "number" ? undefined : statusOrInit.headers);
    // Baseline (Next on Node) emits relative Location headers for
    // same-origin redirects and absolute ones for cross-host (e.g. the
    // apex → www canonical redirect). Collapse only when the redirect
    // target lives on the origin of the request being served.
    const raw = String(url);
    let location = raw;
    try {
      const parsed = new URL(raw);
      if (currentRequestOrigin !== null && parsed.origin === currentRequestOrigin) {
        location = parsed.pathname + parsed.search + parsed.hash;
      }
    } catch {
      location = raw;
    }
    headers.set("location", location);
    return new NextResponse(null, { status, headers });
  }

  static rewrite(url: string | URL): NextResponse {
    const headers = new Headers();
    headers.set("x-middleware-rewrite", String(url));
    return new NextResponse(null, { status: 200, headers });
  }

  static next(init?: ResponseInit): NextResponse {
    const headers = new Headers(init?.headers);
    headers.set("x-middleware-next", "1");
    return new NextResponse(null, { status: 200, headers });
  }
}

/** after(fn): run once the response has been sent. No anban route module
 * registers after() callbacks yet; wired to the request scope the same way
 * form-like's worker does so future call sites work unchanged. */
export function after(fn: () => unknown): void {
  const ctx = requestContextOrNull();
  if (ctx) {
    ctx.defer(fn);
  } else {
    void Promise.resolve().then(fn).catch(() => {});
  }
}

/** revalidatePath()/revalidateTag(): every worker route renders per request,
 * so there is no cache to invalidate. */
export function revalidatePath(): void {}
export function revalidateTag(): void {}

export const unstable_noStore = () => {};
