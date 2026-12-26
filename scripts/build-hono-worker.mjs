import { build } from "esbuild";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".hono");
const assets = path.join(output, "assets");
await rm(output, { recursive: true, force: true });
await mkdir(assets, { recursive: true });
await cp(path.join(root, "public"), assets, { recursive: true });

const aliases = {
  "next/server": path.join(root, "server/next-shims/server.ts"),
  "next/navigation": path.join(root, "server/next-shims/navigation-server.ts"),
  "next/link": path.join(root, "server/next-shims/link.tsx"),
  "next/font/google": path.join(root, "server/next-shims/font.tsx"),
  "next/headers": path.join(root, "server/next-shims/headers.ts"),
};
await build({
  absWorkingDir: root,
  entryPoints: ["server/hono-worker.ts"],
  outfile: path.join(output, "worker.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "es2022",
  conditions: ["worker", "browser", "module"],
  // workerd has no MessageChannel global and react-dom's development server
  // build requires it in its scheduler; the production build does not.
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { "@": root, ...aliases },
  external: ["node:async_hooks"],
  loader: { ".css": "empty" },
  plugins: [{
    name: "ignore-css-imports-in-worker",
    setup(build) {
      build.onLoad({ filter: /\\.css$/ }, () => ({ contents: "", loader: "js" }));
    },
  }],
  logLevel: "info",
});
const sourceCss = await readFile(path.join(root, "app/globals.css"), "utf8");
const processedCss = await postcss([tailwindcss()]).process(sourceCss, { from: path.join(root, "app/globals.css") });
await writeFile(path.join(assets, "globals.css"), processedCss.css);
await mkdir(path.join(assets, "hono"), { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ["client/entry.tsx"],
  outfile: path.join(assets, "hono/client-entry.js"),
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  conditions: ["browser"],
  alias: {
    "@": root,
    "next/navigation": path.join(root, "server/next-shims/navigation-client.ts"),
    "next/link": path.join(root, "server/next-shims/link.tsx"),
    "next/font/google": path.join(root, "server/next-shims/font.tsx"),
  },
  loader: { ".css": "empty" },
  plugins: [{
    name: "ignore-css-imports-in-client",
    setup(build) {
      build.onLoad({ filter: /\\.css$/ }, () => ({ contents: "", loader: "js" }));
    },
  }],
  logLevel: "info",
});

// Publish the exact route registry and static asset inventory at build time.
const bundle = await readFile(path.join(output, "worker.js"), "utf8");
if (/opennext|open-next/i.test(bundle)) throw new Error("OpenNext runtime marker found in Hono bundle");
const listed = (await readdir(assets)).sort();
await writeFile(path.join(output, "assets.json"), JSON.stringify(listed));
