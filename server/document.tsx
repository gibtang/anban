import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server.browser";
import RootLayout, { metadata as rootMetadata } from "../app/layout";
import { escapeAttribute } from "./html";
import type { MetadataLike } from "./metadata-types";

export type { MetadataLike };

/**
 * Server-side document rendering for the Hono worker. The page tree — root
 * layout chrome (fonts, providers, JSON-LD) plus the route's own layouts and
 * page component — renders through react-dom/server exactly like the Next
 * runtime SSRs it; the head is resolved from the same metadata exports Next
 * would merge. renderToStaticMarkup keeps the markup comparable with what
 * Next emits for these routes.
 */

const METADATA_BASE = "https://www.getanban.com";

const FONTS_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Geist+Mono&family=Instrument+Sans:wght@400;500;600;700&family=Instrument+Serif:ital,wght@0,400;1,400&display=swap";

const FONT_VARIABLES_STYLE =
  ":root{--font-instrument-sans:'Instrument Sans';--font-instrument-serif:'Instrument Serif';--font-geist-mono:'Geist Mono';}";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type Island = { entry: string; props: unknown };

export type HeadTags = {
  title: string;
  description: string;
  author: string;
  authorUrl: string;
  keywords: string;
  robots: string;
  canonical: string | null;
  openGraph: Array<[string, string]>;
  twitter: Array<[string, string]>;
  appleIcon: string | null;
};

/** Resolves the head fields exactly the way Next 16 resolves the metadata
 * these routes emit (verified against the pre-migration production HTML):
 * top-level keys shallow-merge with the page winning; a page-level
 * openGraph/twitter object replaces the layout's whole object, with
 * og:title/og:description (and twitter:title/description) falling back to the
 * resolved title/description; canonical/og:url resolve against metadataBase. */
export function resolveHead(page: MetadataLike | undefined): HeadTags {
  const layout = rootMetadata as MetadataLike;

  const title = (page?.title ?? layout.title) as string;
  const description = (page?.description ?? layout.description) as string;

  const authors = (layout.authors ?? []) as Array<{ name?: string; url?: string }>;
  const author = authors[0]?.name ?? "";
  const authorUrl = authors[0]?.url ?? "";

  const keywords = Array.isArray(layout.keywords) ? layout.keywords.join(",") : (layout.keywords as string) ?? "";

  const robotsMeta = page?.robots ?? layout.robots;
  let robots = "";
  if (typeof robotsMeta === "string") robots = robotsMeta;
  else if (robotsMeta && typeof robotsMeta === "object") {
    const r = robotsMeta as { index?: unknown; follow?: unknown };
    const index = r.index === undefined || r.index === true || r.index === "index";
    const follow = r.follow === undefined || r.follow === true || r.follow === "follow";
    robots = `${index ? "index" : "noindex"}, ${follow ? "follow" : "nofollow"}`;
  } else if (robotsMeta === false) robots = "noindex, nofollow";

  const canonicalRaw = (page?.alternates as { canonical?: unknown } | undefined)?.canonical;
  const canonical = typeof canonicalRaw === "string" ? resolveUrl(canonicalRaw) : null;

  const openGraph: Array<[string, string]> = [];
  const og = (page?.openGraph ?? layout.openGraph) as MetadataLike["openGraph"] | undefined;
  if (og && typeof og === "object") {
    const ogTitle = (og as { title?: string }).title;
    const ogDescription = (og as { description?: string }).description;
    const ogUrl = (og as { url?: string }).url;
    if (ogTitle !== undefined) openGraph.push(["og:title", ogTitle]);
    if (ogDescription !== undefined) openGraph.push(["og:description", ogDescription]);
    if (ogUrl !== undefined) openGraph.push(["og:url", resolveUrl(ogUrl)]);
    const siteName = (og as { siteName?: string }).siteName;
    if (siteName !== undefined) openGraph.push(["og:site_name", siteName]);
    const type = (og as { type?: string }).type;
    if (type !== undefined) openGraph.push(["og:type", type]);
    const locale = (og as { locale?: string }).locale;
    if (locale !== undefined) openGraph.push(["og:locale", locale]);
    const images = (og as { images?: Array<{ url: string; width?: number; height?: number; alt?: string }> }).images;
    for (const image of images ?? []) {
      openGraph.push(["og:image", resolveUrl(image.url)]);
      if (image.width !== undefined) openGraph.push(["og:image:width", String(image.width)]);
      if (image.height !== undefined) openGraph.push(["og:image:height", String(image.height)]);
      if (image.alt !== undefined) openGraph.push(["og:image:alt", image.alt]);
    }
  }

  const twitter: Array<[string, string]> = [];
  const tw = (page?.twitter ?? layout.twitter) as MetadataLike["twitter"] | undefined;
  if (tw && typeof tw === "object") {
    const t = tw as { card?: string; title?: string; description?: string; images?: string | Array<string | { url: string }> };
    if (t.card !== undefined) twitter.push(["twitter:card", t.card]);
    if (t.title !== undefined) twitter.push(["twitter:title", t.title]);
    if (t.description !== undefined) twitter.push(["twitter:description", t.description]);
    const images = t.images;
    const first = Array.isArray(images) ? images[0] : images;
    if (first !== undefined) {
      twitter.push(["twitter:image", resolveUrl(typeof first === "string" ? first : first.url)]);
    }
  }

  const appleIcon = ((layout.icons as { apple?: string } | undefined)?.apple) ?? null;

  return {
    title,
    description,
    author,
    authorUrl,
    keywords,
    robots,
    canonical,
    openGraph,
    twitter,
    appleIcon,
  };
}

/** Next-style URL resolution against metadataBase; the root path collapses
 * to the bare origin (production HTML shows https://www.getanban.com for '/'). */
function resolveUrl(value: string): string {
  const url = new URL(value, METADATA_BASE);
  const resolved = url.toString();
  if (url.pathname === "/" && resolved.endsWith("/")) return resolved.slice(0, -1);
  return resolved;
}

export function headTagsToHtml(head: HeadTags): string {
  const tags: string[] = [
    '<meta charSet="utf-8"/>',
    '<meta name="viewport" content="width=device-width, initial-scale=1"/>',
    `<title>${escapeHtml(head.title)}</title>`,
    `<meta name="description" content="${escapeHtml(head.description)}"/>`,
  ];
  if (head.authorUrl) tags.push(`<link rel="author" href="${escapeHtml(head.authorUrl)}"/>`);
  if (head.author) tags.push(`<meta name="author" content="${escapeHtml(head.author)}"/>`);
  if (head.keywords) tags.push(`<meta name="keywords" content="${escapeHtml(head.keywords)}"/>`);
  if (head.robots) tags.push(`<meta name="robots" content="${escapeHtml(head.robots)}"/>`);
  if (head.canonical) tags.push(`<link rel="canonical" href="${escapeHtml(head.canonical)}"/>`);
  for (const [property, content] of head.openGraph) {
    tags.push(`<meta property="${property}" content="${escapeHtml(content)}"/>`);
  }
  for (const [name, content] of head.twitter) {
    tags.push(`<meta name="${name}" content="${escapeHtml(content)}"/>`);
  }
  if (head.appleIcon) tags.push(`<link rel="apple-touch-icon" href="${escapeHtml(head.appleIcon)}"/>`);
  return tags.join("");
}

/** Renders the full document: the REAL root layout (fonts shimmed, JSON-LD +
 * providers from the same component Next renders) around the page tree, with
 * the resolved head injected and the island bootstrap attached when the route
 * is interactive. */
export async function renderDocument(head: HeadTags, pageTree: ReactNode, island?: Island): Promise<string> {
  const stream = await renderToReadableStream(<RootLayout>{pageTree}</RootLayout>);
  await stream.allReady;
  const body = await new Response(stream).text();
  const islandScript = island
    ? `<script type="module" src="/hono/${island.entry}.js" data-island-args="${escapeAttribute(JSON.stringify(island.props))}"></script>`
    : "";
  const headHtml =
    '<link rel="preconnect" href="https://fonts.googleapis.com"/>' +
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/>' +
    `<link rel="stylesheet" href="${FONTS_STYLESHEET}"/>` +
    `<style>${FONT_VARIABLES_STYLE}</style>` +
    '<link rel="stylesheet" href="/globals.css"/>' +
    headTagsToHtml(head);
  const withHead = injectAfterHtmlOpen(body, `<head>${headHtml}</head>`);
  return `<!DOCTYPE html>${withHead.replace("</body>", `${islandScript}</body>`)}`;
}

function injectAfterHtmlOpen(document_: string, headHtml: string): string {
  const htmlOpenEnd = document_.indexOf(">"); // end of the opening <html ...> tag
  if (htmlOpenEnd === -1) return document_;
  return document_.slice(0, htmlOpenEnd + 1) + headHtml + document_.slice(htmlOpenEnd + 1);
}
