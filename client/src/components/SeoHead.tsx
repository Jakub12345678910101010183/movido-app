/**
 * Keeps <head> in step with the page when the visitor navigates without a
 * reload. The first load already has the right tags: marketing pages get them
 * in their prerendered HTML (scripts/prerender.mjs), app screens get a noindex
 * shell. Crawlers read that static HTML; this is for people and tab titles.
 */

import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { SITE_URL, appTitleFor, pageFor } from "@/lib/seo";

function setMeta(selector: string, attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export default function SeoHead() {
  const [location] = useLocation();
  const first = useRef(true);

  useEffect(() => {
    // A client side move to another page starts at the top, like a full load.
    if (first.current) first.current = false;
    else if (!window.location.hash) window.scrollTo(0, 0);
  }, [location]);

  useEffect(() => {
    const page = pageFor(location);
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

    if (!page) {
      document.title = appTitleFor(location);
      // App screens are not indexed and have no canonical of their own.
      canonical?.remove();
      return;
    }

    const url = `${SITE_URL}${page.path === "/" ? "/" : page.path}`;
    document.title = page.title;
    setMeta('meta[name="description"]', "name", "description", page.description);
    setMeta('meta[property="og:url"]', "property", "og:url", url);
    setMeta('meta[property="og:title"]', "property", "og:title", page.title);
    setMeta('meta[property="og:description"]', "property", "og:description", page.description);
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", page.title);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", page.description);

    if (canonical) {
      canonical.href = url;
    } else {
      const link = document.createElement("link");
      link.rel = "canonical";
      link.href = url;
      document.head.appendChild(link);
    }
  }, [location]);

  return null;
}
