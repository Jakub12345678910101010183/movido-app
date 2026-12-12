// Supabase Edge Function — Create a Stripe Customer Portal session for the
// caller's organisation (update card, see invoices, cancel the subscription).
//
// Deploy with verify_jwt = true. Identity comes from auth.getUser(<token>),
// authority from public.users: only an organisation's admin can open the
// portal, and it always opens for the Stripe customer stored on that
// organisation, never for anything in the request body.
//
// The flow is in portal.ts. The Customer Portal must be enabled in the Stripe
// dashboard (Settings > Billing > Customer portal) for the key's mode, or
// Stripe refuses to create the session (502 PORTAL_FAILED).
//
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//          STRIPE_SECRET_KEY

import Stripe from "https://esm.sh/stripe@14.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { startPortal } from "./portal.ts";

const SITE_URL = "https://www.movidologistics.uk";
const ALLOWED_ORIGINS = [SITE_URL, "https://movidologistics.uk"];

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : SITE_URL,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(req: Request, status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

function readBearerToken(req: Request): string | null {
  const [scheme, ...rest] = (req.headers.get("Authorization") ?? "").split(" ");
  if (scheme.toLowerCase() !== "bearer") return null;
  const token = rest.join(" ").trim();
  return token.length > 0 ? token : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, 405, { error: "METHOD_NOT_ALLOWED" });

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey) {
    console.error("billing_not_configured");
    return json(req, 503, { error: "BILLING_NOT_CONFIGURED" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const token = readBearerToken(req);
  if (!token) return json(req, 401, { error: "UNAUTHENTICATED" });
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await caller.auth.getUser(token);
  if (userErr || !userData?.user) return json(req, 401, { error: "UNAUTHENTICATED" });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });

  const result = await startPortal({
    db: admin,
    stripe: {
      createPortalSession: (params) => stripe.billingPortal.sessions.create(params),
    },
    siteUrl: SITE_URL,
    log: (...args) => console.error(...args),
  }, userData.user);
  return json(req, result.status, result.body);
});
