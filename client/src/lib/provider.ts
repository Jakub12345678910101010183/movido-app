/**
 * Public details of the business that provides MOViDO. Used by the footer,
 * pricing page and legal pages so they never drift apart.
 */
export const PROVIDER = {
  product: "MOViDO",
  business: "Mario Builds AI",
  owner: "Mariusz Kozlowski",
  status: "sole trader",
  location: "Northampton, United Kingdom",
  website: "https://mariobuildsai.co.uk",
  websiteLabel: "mariobuildsai.co.uk",
  email: "info@mariobuildsai.co.uk",
  /** Same public number as on mariobuildsai.co.uk. */
  phone: "07446 377863",
  phoneE164: "+447446377863",
  instagram: "https://www.instagram.com/mario.buildsai/",
} as const;

export const tel = () => `tel:${PROVIDER.phoneE164}`;

export const mailto = (subject?: string) =>
  `mailto:${PROVIDER.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
