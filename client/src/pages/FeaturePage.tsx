/**
 * Public feature page (vehicle checks, proof of delivery, route planner,
 * customer tracking). The copy lives in content/marketing.ts so the FAQ in the
 * structured data matches the page.
 */

import { Link } from "wouter";
import { ArrowRight, CheckCircle2, ClipboardCheck, FileCheck, MapPin, Route as RouteIcon, Tag } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { FEATURE_PAGES, type FeaturePage as FeaturePageData } from "@/content/marketing";

const ICONS: Record<string, typeof MapPin> = {
  "vehicle-checks": ClipboardCheck,
  "proof-of-delivery": FileCheck,
  "route-planner": RouteIcon,
  "customer-tracking": MapPin,
};

export default function FeaturePage({ page }: { page: FeaturePageData }) {
  const Icon = ICONS[page.slug] ?? CheckCircle2;
  const others = FEATURE_PAGES.filter((f) => f.slug !== page.slug);

  return (
    <div className="min-h-screen bg-terminal marketing">
      <Navbar />

      <main>
        <section className="pt-32 pb-16 relative overflow-hidden">
          <div className="absolute inset-0 grid-pattern opacity-50" />
          <div className="absolute left-1/2 top-24 -translate-x-1/2 w-[36rem] h-[36rem] max-w-full bg-primary/10 rounded-full blur-3xl" aria-hidden="true" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-primary/30 bg-primary/5">
                <Icon className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-primary">{page.badge}</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">{page.h1}</h1>
              <p className="text-lg md:text-xl text-muted-foreground mb-6">{page.answer}</p>
              <p className="inline-flex items-center gap-2 text-sm text-foreground mb-8">
                <Tag className="w-4 h-4 text-primary" />
                {page.plan}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" className="glow-cyan-sm group">
                  <Link href="/login?mode=register">
                    Start free trial
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-border hover:border-primary/50 hover:bg-primary/5">
                  <Link href="/pricing">See pricing</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-card/30">
          <div className="container">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto">
              {page.sections.map((section) => (
                <div key={section.title} className="card-terminal p-6">
                  <h2 className="text-xl font-semibold mb-4">{section.title}</h2>
                  <ul className="space-y-3">
                    {section.points.map((point) => (
                      <li key={point} className="flex items-start gap-3">
                        <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0 mt-1" />
                        <span className="text-sm text-muted-foreground">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="container">
            <h2 className="text-3xl font-bold mb-10 text-center">Questions</h2>
            <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {page.faqs.map((faq) => (
                <div key={faq.question} className="card-terminal p-6">
                  <h3 className="font-semibold mb-2">{faq.question}</h3>
                  <p className="text-sm text-muted-foreground">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 bg-card/30 border-y border-border">
          <div className="container">
            <h2 className="text-2xl font-bold mb-6 text-center">More MOViDO features</h2>
            <div className="grid sm:grid-cols-3 gap-4 max-w-4xl mx-auto">
              {others.map((f) => {
                const OtherIcon = ICONS[f.slug] ?? CheckCircle2;
                return (
                  <Link
                    key={f.slug}
                    href={f.path}
                    className="card-terminal p-5 flex items-center gap-3 hover:border-primary/40 transition-colors"
                  >
                    <OtherIcon className="w-5 h-5 text-primary flex-shrink-0" />
                    <span className="font-medium">{f.navLabel}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-24 relative overflow-hidden">
          <div className="absolute inset-0 grid-pattern opacity-30" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-4xl font-bold mb-4">Try MOViDO with your own fleet</h2>
              <p className="text-muted-foreground text-lg mb-8">
                Run real jobs free for 14 days with up to 5 vehicles. No card needed.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" className="glow-cyan">
                  <Link href="/login?mode=register">Start free trial</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/pricing">See pricing</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
