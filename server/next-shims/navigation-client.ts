import { notFound, redirect, isNextNotFoundError, isNextRedirectError } from "./navigation-errors";

// next/navigation shim for the ISLAND (browser) build. Hydrated client
// components read the real browser location; route params come from the
// island bootstrap (hydration-shared sets window.__ANBAN_ROUTE__ from the
// data-island-args payload before hydration runs). useRouter drives full
// page navigations, matching the island model (every navigation SSRs fresh).
export { notFound, redirect, isNextNotFoundError, isNextRedirectError };

type RouteWindow = Window & { __ANBAN_ROUTE__?: { params?: Record<string, string> } };

export function usePathname(): string {
  return typeof window === "undefined" ? "" : window.location.pathname;
}

export function useSearchParams(): URLSearchParams {
  return typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
}

export function useParams(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const injected = (window as RouteWindow).__ANBAN_ROUTE__?.params;
  if (injected) return injected;
  // Fallback for non-island imports: derive the common [id]/[token] shape.
  const segment = window.location.pathname.split("/").filter(Boolean);
  return segment.length >= 2 ? { id: segment[1], token: segment[1] } : {};
}

export function useRouter(): {
  push(href: string): void;
  replace(href: string): void;
  back(): void;
  refresh(): void;
  prefetch(): void;
} {
  return {
    push(href: string) {
      if (typeof window !== "undefined") window.location.assign(href);
    },
    replace(href: string) {
      if (typeof window !== "undefined") window.location.replace(href);
    },
    back() {
      if (typeof window !== "undefined") window.history.back();
    },
    refresh() {
      if (typeof window !== "undefined") window.location.reload();
    },
    prefetch() {},
  };
}

export function useSelectedLayoutSegments(): string[] {
  return [];
}
