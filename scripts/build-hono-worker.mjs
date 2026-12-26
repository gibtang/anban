import { build } from "esbuild";
import { defineEnv } from "unenv";
import { cloudflare } from "@cloudflare/unenv-preset";

// The MongoDB driver's CommonJS graph needs the same Node-compat layer the
// OpenNext worker provided: unenv aliases what workerd lacks (fs, http,
// child_process, …) to polyfill modules, and the runtime-provided builtins
// stay external for workerd's nodejs_compat to resolve. The banner require
// maps those externals so the driver's lazy require() calls (which esbuild
// cannot rewrite to static imports) resolve at runtime instead of throwing.
const { env: unenvEnv } = defineEnv({ presets: [cloudflare] });

const NATIVE_NODE_MODULES = [
  "assert", "async_hooks", "buffer", "crypto", "diagnostics_channel", "dns",
  "events", "https", "module", "net", "os", "path", "perf_hooks", "process",
  "punycode", "querystring", "readline", "stream", "string_decoder", "timers",
  "timers/promises", "tls", "url", "util", "v8", "zlib"
];
const requireShim = [
  ...NATIVE_NODE_MODULES.map((name) => `import * as __mod_${name.replace(/[^a-z0-9]/g, "_")} from "node:${name}";`),
  `const __nodeModules = {`,
  ...NATIVE_NODE_MODULES.map((name) => `  "node:${name}": __mod_${name.replace(/[^a-z0-9]/g, "_")},`),
  `};`,
  `const require = (id) => {`,
  `  const mod = __nodeModules[id] ?? __nodeModules["node:" + id];`,
  `  if (!mod) throw new Error('Dynamic require of "' + id + '" is not supported');`,
  `  return mod.default ?? mod;`,
  `};`
].join("\n");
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
  alias: { "@": root, ...aliases, ...unenvEnv.alias },
  external: ["node:async_hooks"],
  banner: { js: requireShim },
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
