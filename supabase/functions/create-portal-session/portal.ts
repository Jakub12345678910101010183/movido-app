// Billing portal flow for create-portal-session, with the database and Stripe
// calls passed in so it can be unit-tested (no Deno or URL imports).
//
// Only an organisation's admin can open the Stripe Customer Portal, and only
// for the Stripe customer stored on that organisation (written by
// create-checkout-session and by stripe-webhook on every subscription event).
// Nothing in the request body is used.

// deno-lint-ignore no-explicit-any
export type Db = { from(table: string): any }; // supabase-js client (service role)

export type StripeLike = {
  createPortalSession(params: { customer: string; return_url: string }): Promise<{ url: string | null }>;
};

export type Deps = {
  db: Db;
  stripe: StripeLike;
  siteUrl: string;
  log(...args: unknown[]): void;
};

export type Result = { status: number; body: Record<string, unknown> };

// Where the portal's "Return to MOViDO" link goes: the page that shows the plan.
export const RETURN_PATH = "/settings?billing=updated";

// Stripe answers 404 / resource_missing for a customer that does not exist in
// this key's mode (e.g. a test customer with a live key).
function isMissing(err: unknown): boolean {
  const e = err as { statusCode?: number; code?: string } | null;
  return e?.statusCode === 404 || e?.code === "resource_missing";
}

export async function startPortal(deps: Deps, user: { id: string }): Promise<Result> {
  const { data: profile, error: profileError } = await deps.db
    .from("users")
    .select("role, organization_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    deps.log("profile_lookup_failed", profileError.code ?? "unknown");
    return { status: 502, body: { error: "PORTAL_FAILED" } };
  }
  if (!profile?.organization_id || profile.role !== "admin") {
    return { status: 403, body: { error: "ADMIN_ONLY" } };
  }
  const orgId: string = profile.organization_id;

  const { data: org, error: orgError } = await deps.db
    .from("organizations")
    .select("id, stripe_customer_id")
    .eq("id", orgId)
    .maybeSingle();
  if (orgError) {
    deps.log("organization_lookup_failed", orgError.code ?? "unknown");
    return { status: 502, body: { error: "PORTAL_FAILED" } };
  }
  if (!org) return { status: 404, body: { error: "ORGANIZATION_NOT_FOUND" } };

  const customerId: string | null = org.stripe_customer_id ?? null;
  if (!customerId) return { status: 409, body: { error: "NO_BILLING_ACCOUNT" } };

  try {
    const session = await deps.stripe.createPortalSession({
      customer: customerId,
      return_url: `${deps.siteUrl}${RETURN_PATH}`,
    });
    if (!session.url) {
      deps.log("portal_without_url");
      return { status: 502, body: { error: "PORTAL_FAILED" } };
    }
    return { status: 200, body: { url: session.url } };
  } catch (err) {
    if (isMissing(err)) {
      deps.log("portal_customer_missing");
      return { status: 409, body: { error: "NO_BILLING_ACCOUNT" } };
    }
    deps.log("portal_failed", err instanceof Error ? err.message : "unknown");
    return { status: 502, body: { error: "PORTAL_FAILED" } };
  }
}
