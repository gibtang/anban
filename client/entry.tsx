import { createElement, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import RootLayout from "../app/layout";
import { layoutModules, pageModules } from "./routes.generated";

const path = window.location.pathname;
const match = (route: string) => {
  const keys: string[] = [];
  const pattern = route.split("/").filter(Boolean).map((segment) => {
    if (segment.startsWith(":")) { keys.push(segment.slice(1)); return "([^/]+)"; }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  const values = new RegExp(`^/${pattern.join("/")}/*$`).exec(path);
  return values ? Object.fromEntries(keys.map((key, index) => [key, decodeURIComponent(values[index + 1])])) : null;
};
const selected = pageModules.map((route) => ({ route, params: match(route.route) })).find((item) => item.params !== null);
if (!selected) throw new Error(`No client page matches ${path}`);
const Page = selected.route.module.default as (props: Record<string, unknown>) => ReactNode;
const pageProps = { params: Promise.resolve(selected.params ?? {}) };
let pageTree: ReactNode = createElement(Page, pageProps);
const dir = selected.route.dir;
const applicableLayouts = layoutModules
  .filter((layout) => layout.dir !== "" && (dir === layout.dir || dir.startsWith(`${layout.dir}/`)))
  .sort((a, b) => a.dir.length - b.dir.length);
for (const layout of applicableLayouts) {
  const Layout = layout.module.default as (props: { children: ReactNode; params?: Promise<Record<string, string>> }) => ReactNode;
  pageTree = createElement(Layout, { children: pageTree, ...pageProps });
}
const script = document.querySelector<HTMLScriptElement>("script[data-island-args]");
const route = script?.dataset.islandArgs ? JSON.parse(script.dataset.islandArgs) as { params?: Record<string, string> } : {};
(window as Window & { __ANBAN_ROUTE__?: { params?: Record<string, string> } }).__ANBAN_ROUTE__ = { params: route.params ?? selected.params ?? {} };
script?.remove();
hydrateRoot(document, createElement(RootLayout, { children: pageTree }));
