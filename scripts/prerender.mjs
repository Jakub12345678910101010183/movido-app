/**
 * Prerenders the public marketing pages after `vite build`.
 *
 * Each page gets full HTML in the first response (its own title, description,
 * canonical, Open Graph tags, JSON-LD and the rendered page), so search engines,
 * AI crawlers and link previews that do not run JavaScript see the content.
 * The browser then hydrates the same markup (client/src/main.tsx).
 *
 * Also writes:
 *   app-shell.html  empty shell for the app screens (login, dashboard, driver...)
 *   404.html        the not found page, served by Vercel with status 404
 *   sitemap.xml     generated from the same page list, with lastmod dates
 *
 * Uses only Node and the SSR bundle Vite builds from client/src/entry-server.tsx.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "dist", "public");
const serverEntry = path.join(root, "dist", "server", "entry-server.js");

const HEAD_MARK = "<!--app-head-->";
const HTML_MARK = "<!--app-html-->";

const template = readFileSync(path.join(outDir, "index.html"), "utf8");
for (const mark of [HEAD_MARK, HTML_MARK]) {
  if (!template.includes(mark)) throw new Error(`Template is missing ${mark}`);
}
if (!existsSync(serverEntry)) throw new Error(`SSR bundle not found at ${serverEntry}`);

const { render, PAGES, NOT_FOUND_TITLE, headHtml, noindexHeadHtml, sitemapXml } = await import(
  pathToFileURL(serverEntry).href
);

const fill = (head, body) => template.replace(HEAD_MARK, head).replace(HTML_MARK, body);

function write(file, html) {
  const target = path.join(outDir, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, html);
  console.log(`  prerendered ${file} (${Buffer.byteLength(html)} bytes)`);
}

// The empty shell must be written before index.html is replaced.
write("app-shell.html", fill(noindexHeadHtml("MOViDO"), ""));

for (const page of PAGES) {
  const body = render(page.path);
  if (!body.includes("<h1")) throw new Error(`No <h1> rendered for ${page.path}`);
  const file = page.path === "/" ? "index.html" : `${page.path.slice(1)}.html`;
  write(file, fill(headHtml(page), body));
}

write("404.html", fill(noindexHeadHtml(NOT_FOUND_TITLE), render("/404")));
writeFileSync(path.join(outDir, "sitemap.xml"), sitemapXml());
console.log(`  wrote sitemap.xml (${PAGES.length} URLs)`);

// The SSR bundle pulls in the Supabase client, which may keep timers alive.
process.exit(0);
