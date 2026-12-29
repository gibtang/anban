import { requestContext } from "../request-context";
import { notFound, redirect, isNextNotFoundError, isNextRedirectError } from "./navigation-errors";

// next/navigation shim for the WORKER build. Server rendering knows the real
// request, so usePathname/useSearchParams/useParams resolve through the
// request scope exactly like the Next runtime feeds them — the nav-active
// state and ?card= deep links render correctly in the SSR HTML.
export { notFound, redirect, isNextNotFoundError, isNextRedirectError };

export function usePathname(): string {
  if (typeof window !== "undefined") return window.location.pathname;
  return requestContext().url.pathname;
}

export function useSearchParams(): URLSearchParams {
  if (typeof window !== "undefined") return new URLSearchParams(window.location.search);
  return requestContext().url.searchParams;
}

export function useParams(): Record<string, string> {
  if (typeof window !== "undefined") {
    return (window as Window & { __ANBAN_ROUTE__?: { params?: Record<string, string> } }).__ANBAN_ROUTE__?.params
      ?? {};
  }
  return requestContext().params;
}

// Actions are inert during SSR — navigation happens via full page loads once
// the island hydrates (the client variant wires real behavior).
export function useRouter(): {
  push(href: string): void;
  replace(href: string): void;
  back(): void;
  refresh(): void;
  prefetch(): void;
} {
  return { push() {}, replace() {}, back() {}, refresh() {}, prefetch() {} };
}

export function useSelectedLayoutSegments(): string[] {
  return [];
}
