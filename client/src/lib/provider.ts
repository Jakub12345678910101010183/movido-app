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
} as const;

export const mailto = (subject?: string) =>
  `mailto:${PROVIDER.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
