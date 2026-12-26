import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appRoot = path.join(root, "app");
const walk = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(absolute));
    else if (entry.name === "page.tsx" || entry.name === "route.ts" || entry.name === "layout.tsx") files.push(absolute);
  }
  return files;
};
const files = await walk(appRoot);
const normalizeSegments = (segments) => segments.filter((segment) => !/^\(.+\)$/.test(segment));
const routePath = (file) => {
  const relative = path.relative(appRoot, path.dirname(file)).split(path.sep);
  const segments = normalizeSegments(relative);
  return "/" + segments.map((segment) => /^\[\.\.\.(.+)\]$/.test(segment) ? "*" : /^\[(.+)\]$/.test(segment) ? `:${segment.slice(1, -1)}` : segment).join("/");
};
const importRows = [];
const pages = [];
const apis = [];
const layouts = [];
for (const file of files.sort()) {
  const relative = `../${path.relative(root, file).split(path.sep).join("/").replace(/\.(?:tsx|ts)$/, "")}`;
  const id = `module${importRows.length}`;
  importRows.push(`import * as ${id} from ${JSON.stringify(relative)};`);
  const dir = path.dirname(file);
  if (file.endsWith("/page.tsx")) pages.push({ id, route: routePath(file), dir: path.relative(appRoot, dir).split(path.sep).join("/") });
  else if (file.endsWith("/route.ts")) apis.push({ id, route: routePath(file), dir: path.relative(appRoot, dir).split(path.sep).join("/") });
  else layouts.push({ id, dir: path.relative(appRoot, dir).split(path.sep).join("/") });
}
const specificity = (route) => route.split("/").filter((segment) => segment !== "" && !segment.startsWith(":") && segment !== "*").length;
pages.sort((a, b) => specificity(b.route) - specificity(a.route));
apis.sort((a, b) => specificity(b.route) - specificity(a.route));
const source = `${importRows.join("\n")}\n\nexport const pageModules = ${JSON.stringify(pages)}.map((r, i) => ({ ...r, module: [${pages.map((page) => page.id).join(", ")}][i] }));\nexport const apiModules = ${JSON.stringify(apis)}.map((r, i) => ({ ...r, module: [${apis.map((api) => api.id).join(", ")}][i] }));\nexport const layoutModules = ${JSON.stringify(layouts)}.map((r, i) => ({ ...r, module: [${layouts.map((layout) => layout.id).join(", ")}][i] }));\n`;
await writeFile(path.join(root, "server/routes.generated.ts"), source);
const clientImports = [];
for (const item of [...pages, ...layouts]) {
  const suffix = item.route ? "/page.tsx" : "/layout.tsx";
  const absolute = path.join(appRoot, item.dir, suffix.slice(1));
  const relative = `../${path.relative(root, absolute).split(path.sep).join("/").replace(/\.(?:tsx|ts)$/, "")}`;
  item.clientId = `clientModule${clientImports.length}`;
  clientImports.push(`import * as ${item.clientId} from ${JSON.stringify(relative)};`);
}
const clientSource = `${clientImports.join("\n")}\n\nexport const pageModules = ${JSON.stringify(pages)}.map((r, i) => ({ ...r, module: [${pages.map((page) => page.clientId).join(", ")}][i] }));\nexport const layoutModules = ${JSON.stringify(layouts)}.map((r, i) => ({ ...r, module: [${layouts.map((layout) => layout.clientId).join(", ")}][i] }));\n`;
await mkdir(path.join(root, "client"), { recursive: true });
await writeFile(path.join(root, "client/routes.generated.ts"), clientSource);
