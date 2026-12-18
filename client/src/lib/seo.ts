/**
 * Search and social metadata for every public page.
 *
 * Used twice: at build time (scripts/prerender.mjs writes these tags into the
 * static HTML of each marketing page, so crawlers and link previews that do not
 * run JavaScript see them) and in the browser (components/SeoHead.tsx updates
 * the head when the visitor moves between pages without a reload).
 */

import { FEATURE_PAGES, PRICES, PRICING_FAQS, type Faq } from "@/content/marketing";
import { PROVIDER } from "@/lib/provider";

export const SITE_URL = "https://www.movidologistics.uk";
export const SITE_NAME = "MOViDO";
export const OG_IMAGE = {
  url: `${SITE_URL}/images/og-movido.jpg`,
  width: 1200,
  height: 630,
  alt: "MOViDO HGV dispatch software: jobs, live driver map and proof of delivery",
};

export type PageMeta = {
  path: string;
  title: string;
  description: string;
  /** ISO date the page content last changed, for the sitemap. */
  lastmod: string;
  changefreq: "weekly" | "monthly" | "yearly";
  priority: string;
  jsonLd: () => object[];
};

const ORG_ID = `${PROVIDER.website}/#organization`;
const SITE_ID = `${SITE_URL}/#website`;
const APP_ID = `${SITE_URL}/#software`;

const organization = () => ({
  "@type": "Organization",
  "@id": ORG_ID,
  name: PROVIDER.business,
  url: PROVIDER.website,
  email: PROVIDER.email,
  telephone: PROVIDER.phoneE164,
  founder: { "@type": "Person", name: PROVIDER.owner },
  address: {
    "@type": "PostalAddress",
    addressLocality: "Northampton",
    addressRegion: "Northamptonshire",
    addressCountry: "GB",
  },
  sameAs: [PROVIDER.instagram],
});

const website = () => ({
  "@type": "WebSite",
  "@id": SITE_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  inLanguage: "en-GB",
  publisher: { "@id": ORG_ID },
});

const unitPrice = (price: number, unitText: string, billingDuration: string) => ({
  "@type": "UnitPriceSpecification",
  price,
  priceCurrency: "GBP",
  unitText,
  billingDuration,
  valueAddedTaxIncluded: false,
});

const offer = (name: string, monthly: number, annual: number) => ({
  "@type": "Offer",
  name: `${name} plan`,
  url: `${SITE_URL}/pricing`,
  price: monthly,
  priceCurrency: "GBP",
  availability: "https://schema.org/InStock",
  priceSpecification: [
    unitPrice(monthly, "per vehicle per month", "P1M"),
    unitPrice(annual, "per vehicle per year", "P1Y"),
  ],
});

const softwareApplication = () => ({
  "@type": "SoftwareApplication",
  "@id": APP_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  description:
    "Dispatch software for UK haulage: multi stop jobs, live driver tracking, TomTom truck routing, daily vehicle checks, digital proof of delivery and customer tracking links.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web browser",
  inLanguage: "en-GB",
  image: OG_IMAGE.url,
  provider: { "@id": ORG_ID },
  offers: [
    offer("Starter", PRICES.starter.monthly, PRICES.starter.annual),
    offer("Professional", PRICES.professional.monthly, PRICES.professional.annual),
  ],
});

const faqPage = (path: string, faqs: Faq[]) => ({
  "@type": "FAQPage",
  "@id": `${SITE_URL}${path}#faq`,
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.question,
    acceptedAnswer: { "@type": "Answer", text: f.answer },
  })),
});

const webPage = (type: string, path: string, name: string) => ({
  "@type": type,
  "@id": `${SITE_URL}${path}#webpage`,
  url: `${SITE_URL}${path}`,
  name,
  inLanguage: "en-GB",
  isPartOf: { "@id": SITE_ID },
  publisher: { "@id": ORG_ID },
});

const graph = (...nodes: object[]) => [{ "@context": "https://schema.org", "@graph": nodes }];

export const PAGES: PageMeta[] = [
  {
    path: "/",
    title: "MOViDO | HGV Dispatch Software for UK Hauliers",
    description:
      "Dispatch software for UK haulage, built in Northampton. Multi stop jobs, live driver tracking, TomTom truck routing, daily vehicle checks, digital proof of delivery and customer tracking links. From £19 per vehicle a month.",
    lastmod: "2026-12-18",
    changefreq: "weekly",
    priority: "1.0",
    jsonLd: () => graph(organization(), website(), softwareApplication()),
  },
  {
    path: "/pricing",
    title: "Pricing | MOViDO HGV dispatch software from £19 per vehicle",
    description:
      "MOViDO pricing for UK hauliers: Starter £19 and Professional £35 per vehicle per month, or £190 and £350 per vehicle per year. 14 day free trial for up to 5 vehicles, no card needed. No VAT is charged.",
    lastmod: "2026-12-18",
    changefreq: "monthly",
    priority: "0.9",
    jsonLd: () =>
      graph(
        webPage("WebPage", "/pricing", "MOViDO pricing"),
        softwareApplication(),
        faqPage("/pricing", PRICING_FAQS),
        organization(),
      ),
  },
  ...FEATURE_PAGES.map<PageMeta>((f) => ({
    path: f.path,
    title: f.title,
    description: f.description,
    lastmod: "2026-12-18",
    changefreq: "monthly",
    priority: "0.8",
    jsonLd: () =>
      graph(
        webPage("WebPage", f.path, f.h1),
        faqPage(f.path, f.faqs),
        organization(),
      ),
  })),
  {
    path: "/about",
    title: "About MOViDO | Dispatch software built by an HGV driver",
    description:
      "MOViDO is dispatch software for small UK haulage firms, made by Mario Builds AI in Northampton. Run by Mariusz Kozlowski, an HGV driver, as a sole trader.",
    lastmod: "2026-12-18",
    changefreq: "yearly",
    priority: "0.5",
    jsonLd: () => graph(webPage("AboutPage", "/about", "About MOViDO"), organization()),
  },
  {
    path: "/contact",
    title: "Contact MOViDO | Email, phone and support",
    description:
      "Contact MOViDO by email at info@mariobuildsai.co.uk or by phone on 07446 377863. Based in Northampton, UK. We aim to reply within two working days.",
    lastmod: "2026-12-18",
    changefreq: "yearly",
    priority: "0.5",
    jsonLd: () => graph(webPage("ContactPage", "/contact", "Contact MOViDO"), organization()),
  },
  {
    path: "/privacy",
    title: "Privacy Policy | MOViDO",
    description:
      "How MOViDO and Mario Builds AI collect, use and protect personal data, including driver location, proof of delivery and customer tracking links.",
    lastmod: "2026-12-18",
    changefreq: "yearly",
    priority: "0.3",
    jsonLd: () => graph(webPage("WebPage", "/privacy", "Privacy Policy"), organization()),
  },
  {
    path: "/terms",
    title: "Terms of Service | MOViDO",
    description:
      "The terms for using MOViDO dispatch software: free trial, plans and payment, cancellation, your data, acceptable use and liability.",
    lastmod: "2026-12-18",
    changefreq: "yearly",
    priority: "0.3",
    jsonLd: () => graph(webPage("WebPage", "/terms", "Terms of Service"), organization()),
  },
];

/** Titles for screens that are not indexed (app routes, sign in, 404). */
const APP_TITLES: Array<[RegExp, string]> = [
  [/^\/login/, "Sign in | MOViDO"],
  [/^\/driver/, "Driver | MOViDO"],
  [/^\/track\//, "Delivery tracking | MOViDO"],
  [/^\/reset-password/, "Reset password | MOViDO"],
  [/^\/accept-invitation/, "Accept invitation | MOViDO"],
  [/^\/(dashboard|jobs|fleet|drivers|messenger|maintenance|vehicle-checks|pod|reports|team|settings|incidents)/, "Dispatch Centre | MOViDO"],
];

export const NOT_FOUND_TITLE = "Page not found | MOViDO";

export const pageFor = (path: string) => PAGES.find((p) => p.path === path);

export function appTitleFor(path: string): string {
  for (const [re, title] of APP_TITLES) if (re.test(path)) return title;
  return NOT_FOUND_TITLE;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** JSON for a <script> block; "<" is escaped so the text can never close the tag. */
const jsonForScript = (data: object) => JSON.stringify(data).replace(/</g, "\\u003c");

/** Head tags for an indexable page, written into its static HTML at build time. */
export function headHtml(page: PageMeta): string {
  const url = `${SITE_URL}${page.path === "/" ? "/" : page.path}`;
  return [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:image" content="${OG_IMAGE.url}" />`,
    `<meta property="og:image:width" content="${OG_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${esc(OG_IMAGE.alt)}" />`,
    `<meta property="og:locale" content="en_GB" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE.url}" />`,
    `<meta name="twitter:image:alt" content="${esc(OG_IMAGE.alt)}" />`,
    ...page.jsonLd().map((d) => `<script type="application/ld+json">${jsonForScript(d)}</script>`),
  ].join("\n    ");
}

/** Head for the app shell and the 404 page: never indexed, no canonical. */
export function noindexHeadHtml(title: string): string {
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="robots" content="noindex" />`,
    `<meta name="description" content="MOViDO dispatch software for UK haulage." />`,
  ].join("\n    ");
}

export function sitemapXml(): string {
  const urls = PAGES.map(
    (p) =>
      `  <url><loc>${SITE_URL}${p.path === "/" ? "/" : p.path}</loc><lastmod>${p.lastmod}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
