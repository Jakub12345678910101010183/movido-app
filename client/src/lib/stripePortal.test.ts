import { describe, expect, it, vi } from "vitest";
import { RETURN_PATH, startPortal, type Deps } from "../../../supabase/functions/create-portal-session/portal.ts";

const ORG = "6f1c2b1e-0000-4000-8000-000000000001";
const SITE = "https://www.movidologistics.uk";

type Opts = {
  role?: string; orgId?: string | null; storedCustomer?: string | null; orgMissing?: boolean;
  profileError?: { code: string }; orgError?: { code: string };
  portalError?: Error & { statusCode?: number; code?: string }; portalUrl?: string | null;
};

function setup(o: Opts = {}) {
  const calls = { portals: [] as Record<string, unknown>[], orgLookups: [] as unknown[] };
  const table = (name: string) => ({
    select: () => ({
      eq: (_col: string, value: unknown) => ({
        maybeSingle: async () => {
          if (name === "users") {
            if (o.profileError) return { data: null, error: o.profileError };
            return { data: { role: o.role ?? "admin", organization_id: o.orgId === undefined ? ORG : o.orgId }, error: null };
          }
          calls.orgLookups.push(value);
          if (o.orgError) return { data: null, error: o.orgError };
          if (o.orgMissing) return { data: null, error: null };
          return { data: { id: ORG, stripe_customer_id: o.storedCustomer === undefined ? "cus_stored" : o.storedCustomer }, error: null };
        },
      }),
    }),
  });
  const log = vi.fn();
  const deps: Deps = {
    db: { from: table },
    siteUrl: SITE,
    log,
    stripe: {
      createPortalSession: async (params) => {
        calls.portals.push(params);
        if (o.portalError) throw o.portalError;
        return { url: o.portalUrl === undefined ? "https://billing.stripe.test/p" : o.portalUrl };
      },
    },
  };
  return { deps, calls, log };
}

const user = { id: "user-1" };

describe("create-portal-session", () => {
  it("happy path: 200 + url; portal opened for the organisation's stored customer", async () => {
    const { deps, calls } = setup();
    expect(await startPortal(deps, user)).toEqual({ status: 200, body: { url: "https://billing.stripe.test/p" } });
    expect(calls.orgLookups).toEqual([ORG]);
    expect(calls.portals).toEqual([{ customer: "cus_stored", return_url: `${SITE}${RETURN_PATH}` }]);
  });

  it("returns to the settings page, where the plan is shown", () => {
    expect(RETURN_PATH.startsWith("/settings")).toBe(true);
  });

  it.each(["dispatcher", "driver", "pending"])("non-admin (%s) keeps 403 ADMIN_ONLY, no portal", async (role) => {
    const { deps, calls } = setup({ role });
    expect(await startPortal(deps, user)).toEqual({ status: 403, body: { error: "ADMIN_ONLY" } });
    expect(calls.portals).toHaveLength(0);
  });

  it("a user without an organisation gets 403 ADMIN_ONLY", async () => {
    const { deps, calls } = setup({ orgId: null });
    expect((await startPortal(deps, user)).status).toBe(403);
    expect(calls.portals).toHaveLength(0);
  });

  it("an organisation that never subscribed (no customer) answers 409 NO_BILLING_ACCOUNT", async () => {
    const { deps, calls } = setup({ storedCustomer: null });
    expect(await startPortal(deps, user)).toEqual({ status: 409, body: { error: "NO_BILLING_ACCOUNT" } });
    expect(calls.portals).toHaveLength(0);
  });

  it("a missing organisation answers 404", async () => {
    const { deps } = setup({ orgMissing: true });
    expect(await startPortal(deps, user)).toEqual({ status: 404, body: { error: "ORGANIZATION_NOT_FOUND" } });
  });

  it("database errors answer 502 with no portal and log only the error code", async () => {
    for (const o of [{ profileError: { code: "57P01" } }, { orgError: { code: "57P01" } }]) {
      const { deps, calls, log } = setup(o);
      expect(await startPortal(deps, user)).toEqual({ status: 502, body: { error: "PORTAL_FAILED" } });
      expect(calls.portals).toHaveLength(0);
      expect(log.mock.calls[0][1]).toBe("57P01");
    }
  });

  it("a customer missing in this Stripe mode answers 409 NO_BILLING_ACCOUNT", async () => {
    const err = Object.assign(new Error("No such customer"), { statusCode: 404, code: "resource_missing" });
    const { deps } = setup({ portalError: err });
    expect(await startPortal(deps, user)).toEqual({ status: 409, body: { error: "NO_BILLING_ACCOUNT" } });
  });

  it("any other Stripe error (e.g. portal not configured) answers 502 PORTAL_FAILED", async () => {
    const err = Object.assign(new Error("No configuration provided"), { statusCode: 400 });
    const { deps, log } = setup({ portalError: err });
    expect(await startPortal(deps, user)).toEqual({ status: 502, body: { error: "PORTAL_FAILED" } });
    expect(log).toHaveBeenCalledWith("portal_failed", "No configuration provided");
  });

  it("a session without a url answers 502", async () => {
    const { deps } = setup({ portalUrl: null });
    expect((await startPortal(deps, user)).status).toBe(502);
  });
});
