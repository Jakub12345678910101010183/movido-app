/**
 * Public contact page. Only details that are already public elsewhere are
 * shown here (email, phone, town). No street address is published.
 */

import { Link } from "wouter";
import { Building2, Clock, Mail, MapPin, Phone, ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { PROVIDER, mailto, tel } from "@/lib/provider";

export default function Contact() {
  const items = [
    {
      icon: Mail,
      title: "Email",
      body: (
        <a href={mailto("MOViDO enquiry")} className="text-primary hover:underline break-all">
          {PROVIDER.email}
        </a>
      ),
      note: "For questions, a walkthrough, support or larger fleets.",
    },
    {
      icon: Phone,
      title: "Phone",
      body: (
        <a href={tel()} className="text-primary hover:underline">
          {PROVIDER.phone}
        </a>
      ),
      note: "If we cannot answer, leave a message or send an email.",
    },
    {
      icon: MapPin,
      title: "Location",
      body: <span className="text-foreground">Northampton, UK</span>,
      note: "MOViDO is run from Northampton and works for operators across the UK.",
    },
    {
      icon: Clock,
      title: "Reply times",
      body: <span className="text-foreground">Within two working days</span>,
      note: "Monday to Friday, excluding UK bank holidays.",
    },
  ];

  return (
    <div className="min-h-screen bg-terminal marketing">
      <Navbar />
      <main>
        <section className="pt-32 pb-12 relative">
          <div className="absolute inset-0 grid-pattern opacity-50" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-primary/30 bg-primary/5">
                <Mail className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-primary">Contact</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">Contact MOViDO</h1>
              <p className="text-lg md:text-xl text-muted-foreground">
                Email {PROVIDER.email} or call {PROVIDER.phone}. We are based in Northampton, UK, and aim to reply within two working days.
              </p>
            </div>
          </div>
        </section>

        <section className="pb-16">
          <div className="container">
            <div className="grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {items.map(({ icon: Icon, title, body, note }) => (
                <div key={title} className="card-terminal p-6">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                  <h2 className="text-lg font-semibold mb-2">{title}</h2>
                  <p className="text-lg mb-2">{body}</p>
                  <p className="text-sm text-muted-foreground">{note}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 bg-card/30 border-y border-border">
          <div className="container">
            <div className="card-terminal p-6 max-w-4xl mx-auto flex flex-col md:flex-row gap-6 md:items-center">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold mb-2">Who you are dealing with</h2>
                <p className="text-sm text-muted-foreground">
                  MOViDO is a product of {PROVIDER.business}, run by {PROVIDER.owner} as a {PROVIDER.status} in Northampton, UK.
                  Website: <a href={PROVIDER.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{PROVIDER.websiteLabel}</a>.
                  {" "}See the <Link href="/terms" className="text-primary hover:underline">Terms of Service</Link> and the{" "}
                  <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="py-24 relative overflow-hidden">
          <div className="absolute inset-0 grid-pattern opacity-30" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-4xl font-bold mb-4">Prefer to try it first?</h2>
              <p className="text-muted-foreground text-lg mb-8">
                Start a 14 day free trial for up to 5 vehicles. No card needed.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" className="glow-cyan group">
                  <Link href="/login?mode=register">
                    Start free trial
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Link>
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
