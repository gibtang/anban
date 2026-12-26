import "./messagechannel-polyfill";
import { NextResponse, setRedirectOrigin } from "./next-shims/server";
import { Hono } from "hono";
import { createElement, type ReactNode } from "react";
import { renderDocument, resolveHead } from "./document";
import { apiModules, layoutModules, pageModules } from "./routes.generated";
import { createRequestContext, runWithRequestContext } from "./request-context";
import { NextRequest } from "./next-shims/server";
import { isNextNotFoundError, isNextRedirectError } from "./next-shims/navigation-errors";
import { proxy } from "../proxy";
export { setFirebaseTokenVerifierForTests } from "../lib/firebase/verify";

type AssetBinding = { fetch(request: Request): Promise<Response> };
type Bindings = { ASSETS: AssetBinding };
type RouteModule = Record<string, unknown>;
type RegisteredRoute = { route: string; dir: string; module: RouteModule };

type Match = { params: Record<string, string> } | null;
const compileRoute = (route: string) => {
  const keys: string[] = [];
  const parts = route.split("/").filter(Boolean).map((part) => {
    if (part.startsWith(":")) { keys.push(part.slice(1)); return "([^/]+)"; }
    if (part === "*") { keys.push("wildcard"); return "(.+)"; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return { keys, regex: new RegExp(`^/${parts.join("/")}/?$`) };
};
const matchRoute = (route: string, pathname: string): Match => {
  const { keys, regex } = compileRoute(route);
  const match = regex.exec(pathname);
  if (!match) return null;
  return { params: Object.fromEntries(keys.map((key, index) => [key, decodeURIComponent(match[index + 1])])) };
};
const findRoute = (routes: RegisteredRoute[], pathname: string) => {
  for (const route of routes) {
    const match = matchRoute(route.route, pathname);
    if (match) return { route, params: match.params };
  }
  return null;
};

const app = new Hono<{ Bindings: Bindings }>();

app.all("*", async (c) => {
  const original = c.req.raw;
  const url = new URL(original.url);
  const requestContext = createRequestContext(original.headers, url);
  setRedirectOrigin(url.origin);
  try {
    return await runWithRequestContext(requestContext, async () => {
      try {
        const pathname = url.pathname;
        if (pathname.startsWith("/api/")) {
        const found = findRoute(apiModules as unknown as RegisteredRoute[], pathname);
        if (!found) return c.notFound();
        const handler = found.route.module[original.method] as unknown as ((request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response> | Response) | undefined;
        if (!handler) return c.text("Method Not Allowed", 405, { Allow: Object.keys(found.route.module).filter((key) => ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(key)).join(", ") });
        requestContext.params = found.params;
        const response = await handler(new NextRequest(original), { params: Promise.resolve(found.params) });
        return runDeferred(response, requestContext.deferFns);
      }

        const middlewareResponse = proxy(new NextRequest(original) as unknown as Parameters<typeof proxy>[0]);
        const rewrite = middlewareResponse.headers.get("x-middleware-rewrite");
        if (rewrite) {
          const rewritten = new URL(rewrite, url);
          const found = findRoute(apiModules as unknown as RegisteredRoute[], rewritten.pathname);
          if (!found) return c.notFound();
          requestContext.params = found.params;
          const handler = found.route.module[original.method] as unknown as ((request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response> | Response) | undefined;
          if (!handler) return c.text("Method Not Allowed", 405);
          const rewrittenRequest = new NextRequest(new Request(rewritten, original));
          return runDeferred(await handler(rewrittenRequest, { params: Promise.resolve(found.params) }), requestContext.deferFns);
        }
        if (middlewareResponse.status !== 200 || middlewareResponse.headers.has("location")) return middlewareResponse;

      const routeHandler = findRoute(apiModules as unknown as RegisteredRoute[], pathname);
      if (routeHandler) {
        requestContext.params = routeHandler.params;
        const handler = routeHandler.route.module[original.method] as unknown as ((request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response> | Response) | undefined;
        if (!handler) return c.text("Method Not Allowed", 405);
        return runDeferred(await handler(new NextRequest(original), { params: Promise.resolve(routeHandler.params) }), requestContext.deferFns);
      }

      if (/\.(?:png|svg|jpe?g|gif|webp|ico|xml|json|txt|webmanifest|css|js)$/i.test(pathname)) {
        return c.env.ASSETS.fetch(original);
      }
      const found = findRoute(pageModules as unknown as RegisteredRoute[], pathname);
      if (!found) return c.notFound();
      requestContext.params = found.params;
      const module = found.route.module;
      const Page = module.default as (props: Record<string, unknown>) => ReactNode;
      const pageProps = { params: Promise.resolve(found.params) };
      let pageTree: ReactNode = createElement(Page, pageProps);
      const pageDir = found.route.dir;
      const applicableLayouts = (layoutModules as unknown as Array<{ dir: string; module: RouteModule }>)
        .filter((layout) => layout.dir !== "" && (pageDir === layout.dir || pageDir.startsWith(`${layout.dir}/`)))
        .sort((a, b) => a.dir.length - b.dir.length);
      for (const layout of applicableLayouts) {
        const Layout = layout.module.default as (props: { children: ReactNode; params?: Promise<Record<string, string>> }) => ReactNode;
        pageTree = createElement(Layout, { children: pageTree, ...pageProps });
      }
        const metadata = module.metadata as Parameters<typeof resolveHead>[0];
        const html = await renderDocument(resolveHead(metadata), pageTree as never, { entry: "client-entry", props: { params: found.params } });
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
      } catch (error) {
        if (isNextRedirectError(error)) {
          const location = typeof error === "object" && error !== null && "url" in error ? String(error.url) : "/";
          return NextResponse.redirect(new URL(location, url), 307);
        }
        if (isNextNotFoundError(error)) return new Response("Not Found", { status: 404 });
        console.error("Hono worker request failed", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    });
  } finally {
    setRedirectOrigin(null);
  }
});

function runDeferred(response: Response, deferred: Array<() => unknown>): Response {
  for (const callback of deferred) void Promise.resolve().then(callback).catch((error) => console.error("Deferred request callback failed", error));
  return response;
}

export default app;
