/**
 * Public about page: who makes MOViDO and what it is for. Facts only.
 */

import { Link } from "wouter";
import { ArrowRight, Globe, MapPin, ShieldCheck, Truck, UserRound } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { PROVIDER } from "@/lib/provider";

const facts = [
  {
    icon: Truck,
    title: "Made for small UK hauliers",
    text: "Jobs with multiple stops, a live driver map, daily vehicle checks, proof of delivery and customer tracking links, in one web app for the office and the drivers' phones.",
  },
  {
    icon: MapPin,
    title: "Built in Northampton",
    text: "Miles by default, UK time, TomTom truck routing with your vehicle's height and weight, and clean air and low emission zones in England marked on the map.",
  },
  {
    icon: ShieldCheck,
    title: "Your data stays yours",
    text: "Every company's data is kept separate. The database and files are hosted in London. No advertising or third party analytics trackers.",
  },
  {
    icon: Globe,
    title: "Nothing to install",
    text: "Dispatch works in a desktop browser. Drivers sign in at movidologistics.uk/driver on any iPhone or Android phone.",
  },
];

export default function About() {
  return (
    <div className="min-h-screen bg-terminal marketing">
      <Navbar />
      <main>
        <section className="pt-32 pb-12 relative">
          <div className="absolute inset-0 grid-pattern opacity-50" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-primary/30 bg-primary/5">
                <UserRound className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-primary">About</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">About MOViDO</h1>
              <p className="text-lg md:text-xl text-muted-foreground">
                MOViDO is dispatch software for small UK haulage firms. It is made by {PROVIDER.business} in Northampton,
                run by {PROVIDER.owner} (Mario), an HGV driver, as a {PROVIDER.status}.
              </p>
            </div>
          </div>
        </section>

        <section className="pb-16">
          <div className="container">
            <div className="card-terminal p-6 md:p-8 max-w-3xl mx-auto">
              <h2 className="text-2xl font-semibold mb-4">Why it exists</h2>
              <div className="space-y-4 text-muted-foreground">
                <p>
                  MOViDO is built by a driver. The aim is simple: give a small transport office the tools it uses every day, in one place.
                </p>
                <p>
                  Plan jobs, dispatch drivers, follow them on the map, record daily walkaround checks and collect proof of delivery. Your customers get a tracking link for their delivery.
                </p>
                <p>
                  You can try it with your own fleet for 14 days, with up to 5 vehicles and no card.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-card/30">
          <div className="container">
            <div className="grid sm:grid-cols-2 gap-6 max-w-5xl mx-auto">
              {facts.map(({ icon: Icon, title, text }) => (
                <div key={title} className="card-terminal p-6">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                  <h2 className="text-lg font-semibold mb-2">{title}</h2>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-24 relative overflow-hidden">
          <div className="absolute inset-0 grid-pattern opacity-30" />
          <div className="container relative">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-4xl font-bold mb-4">Talk to us or try it</h2>
              <p className="text-muted-foreground text-lg mb-8">
                Questions about plans, features or a walkthrough? Get in touch, or start a free trial.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" className="glow-cyan group">
                  <Link href="/login?mode=register">
                    Start free trial
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/contact">Contact us</Link>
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
