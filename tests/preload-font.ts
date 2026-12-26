// bun test preload: alias the Next runtime surfaces to the Hono worker's
// shims. The production build applies the same aliases in
// scripts/build-hono-worker.mjs; the tests import server/hono-worker.ts
// directly, where bun would otherwise resolve the real `next` package
// (next/font/google needs the Next build pipeline; next/server's
// NextResponse.redirect emits absolute Location headers, unlike the
// baseline OpenNext responses; next/navigation's client hooks have no
// server runtime).
import { Instrument_Sans, Instrument_Serif, Geist_Mono } from "../server/next-shims/font.tsx";
import * as nextServerShim from "../server/next-shims/server.ts";
import * as navigationClientShim from "../server/next-shims/navigation-client.ts";
import Link from "../server/next-shims/link.tsx";

Bun.plugin({
  name: "next-runtime-shims",
  setup(build) {
    build.module("next/font/google", () => ({
      loader: "object",
      exports: { Instrument_Sans, Instrument_Serif, Geist_Mono, default: Instrument_Sans },
    }));
    build.module("next/server", () => ({
      loader: "object",
      exports: nextServerShim,
    }));
    build.module("next/navigation", () => ({
      loader: "object",
      exports: navigationClientShim,
    }));
    build.module("next/link", () => ({
      loader: "object",
      exports: { default: Link },
    }));
  },
});
