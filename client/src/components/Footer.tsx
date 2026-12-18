/**
 * Footer Component - Terminal Noir Design
 * Product, company and legal links with contact details and copyright
 */

import { Link } from "wouter";
import { Truck, Mail, Globe, Phone } from "lucide-react";
import { PROVIDER, mailto, tel } from "@/lib/provider";
import { FEATURE_PAGES, VAT_NOTE } from "@/content/marketing";

const linkClass = "inline-block py-2 text-muted-foreground hover:text-foreground transition-colors";
const iconLinkClass = "flex items-center gap-2 py-2 text-muted-foreground hover:text-foreground transition-colors";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-card/30">
      <div className="container py-12">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Logo & Copyright */}
          <div className="flex flex-col gap-4">
            <Link href="/" className="flex items-center gap-2 w-fit" aria-label="MOViDO home">
              <span className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
                <Truck className="w-4 h-4 text-primary" />
              </span>
              <span className="font-bold text-lg tracking-tight">MOViDO</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              © 2026 MOViDO. Northampton, UK.
            </p>
            <p className="text-sm text-muted-foreground max-w-xs">
              MOViDO is a product of {PROVIDER.business}, run by {PROVIDER.owner} ({PROVIDER.status}). {VAT_NOTE}
            </p>
          </div>

          <nav aria-label="Features" className="text-sm">
            <p className="font-semibold text-foreground mb-2">Features</p>
            <ul>
              {FEATURE_PAGES.map((f) => (
                <li key={f.path}>
                  <Link href={f.path} className={linkClass}>{f.navLabel}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Company" className="text-sm">
            <p className="font-semibold text-foreground mb-2">Company</p>
            <ul>
              <li><Link href="/pricing" className={linkClass}>Pricing</Link></li>
              <li><Link href="/about" className={linkClass}>About</Link></li>
              <li><Link href="/contact" className={linkClass}>Contact</Link></li>
              <li><Link href="/privacy" className={linkClass}>Privacy Policy</Link></li>
              <li><Link href="/terms" className={linkClass}>Terms of Service</Link></li>
            </ul>
          </nav>

          {/* Contact Info */}
          <div className="text-sm">
            <p className="font-semibold text-foreground mb-2">Get in touch</p>
            <ul>
              <li>
                <a href={mailto()} className={iconLinkClass}>
                  <Mail className="w-4 h-4 text-primary flex-shrink-0" />
                  <span className="break-all">{PROVIDER.email}</span>
                </a>
              </li>
              <li>
                <a href={tel()} className={iconLinkClass}>
                  <Phone className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>{PROVIDER.phone}</span>
                </a>
              </li>
              <li>
                <a
                  href={PROVIDER.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={iconLinkClass}
                >
                  <Globe className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>{PROVIDER.websiteLabel}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
