/**
 * Server entry used only at build time to prerender the marketing pages.
 * scripts/prerender.mjs imports the bundle Vite builds from this file.
 */

import { renderToString } from "react-dom/server";
import { Router } from "wouter";
import App from "./App";

export { PAGES, NOT_FOUND_TITLE, headHtml, noindexHeadHtml, sitemapXml } from "./lib/seo";

export function render(path: string): string {
  return renderToString(
    <Router ssrPath={path}>
      <App />
    </Router>,
  );
}
