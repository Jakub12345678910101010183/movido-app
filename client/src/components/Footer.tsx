/**
 * Footer Component - Terminal Noir Design
 * Professional footer with contact info and copyright
 */

import { Link } from "wouter";
import { Truck, Mail, Globe } from "lucide-react";
import { PROVIDER, mailto } from "@/lib/provider";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-card/30">
      <div className="container py-12">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          {/* Logo & Copyright */}
          <div className="flex flex-col items-center md:items-start gap-4">
            <Link href="/">
              <div className="flex items-center gap-2 cursor-pointer">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
                  <Truck className="w-4 h-4 text-primary" />
                </div>
                <span className="font-bold text-lg tracking-tight">MOVIDO</span>
              </div>
            </Link>
            <p className="text-sm text-muted-foreground">
              © 2026 MOViDO. Northampton, UK.
            </p>
            <p className="text-xs text-muted-foreground max-w-xs text-center md:text-left">
              MOViDO is a product of {PROVIDER.business}, run by {PROVIDER.owner} ({PROVIDER.status}).
            </p>
            <nav aria-label="Legal" className="flex gap-4 text-sm">
              <Link href="/privacy" className="text-muted-foreground hover:text-foreground">Privacy Policy</Link>
              <Link href="/terms" className="text-muted-foreground hover:text-foreground">Terms of Service</Link>
            </nav>
          </div>

          {/* Contact Info */}
          <div className="flex flex-col sm:flex-row gap-6 text-sm">
            <a
              href={mailto()}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <Mail className="w-4 h-4 text-primary" />
              <span>{PROVIDER.email}</span>
            </a>
            <a
              href={PROVIDER.website}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <Globe className="w-4 h-4 text-primary" />
              <span>{PROVIDER.websiteLabel}</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
