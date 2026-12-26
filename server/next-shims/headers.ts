import { requestContext } from "../request-context";

/**
 * next/headers replacement backed by the request scope. Read-only: no anban
 * route mutates cookies mid-request (the session cookie is set by the
 * /api/auth/set-cookie handler through the NextResponse shim, which runs
 * against real Response headers, not this shim).
 */
export function headers(): Headers {
  return requestContext().headers;
}

export type RequestCookie = { name: string; value: string };

export function cookies(): {
  get(name: string): RequestCookie | undefined;
  getAll(): RequestCookie[];
} {
  const header = requestContext().headers.get("cookie") ?? "";
  const all = header
    .split(";")
    .map((part) => {
      const eq = part.indexOf("=");
      return eq === -1 ? null : { name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() };
    })
    .filter((c): c is RequestCookie => c !== null);
  return {
    get(name: string) {
      return all.find((c) => c.name === name);
    },
    getAll() {
      return all;
    },
  };
}

export function draftMode(): { isEnabled: boolean } {
  return { isEnabled: false };
}
