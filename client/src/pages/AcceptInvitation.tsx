/**
 * AcceptInvitation — where an invited driver sets a password and activates
 * their account.
 *
 * The invitation link is `/accept-invitation?token=<raw token>`. For a new
 * account the link Supabase sends lands here with the session in the URL hash,
 * which supabase-js consumes on its own (detectSessionInUrl is on); for someone
 * who already has an account, they sign in first and arrive here with a session
 * already established.
 *
 * The token is held in component state only. It is never logged, never written
 * to localStorage or sessionStorage, and it is stripped from the address bar as
 * soon as it has been read, so it cannot leak through history or a Referer
 * header. Only the token parameter is stripped: the Supabase hash is left in
 * place for supabase-js to consume and clear on its own. The token is not
 * hashed here either: a hash sent from the browser would be just as usable as
 * the token, so hashing happens in the Edge Function.
 *
 * Nothing on this page is authoritative. The driver record, the organization
 * and the role all come from the invitation row, inside the accept-invitation
 * function and the RPC behind it. This page sends a token and a password.
 *
 * The invitation is redeemed before the password is set. accept-invitation
 * needs nothing but the token and the caller's verified JWT, so the account is
 * left untouched until the backend has accepted the invitation — an expired,
 * already-used or mismatched one can no longer change the password on its way
 * to being refused. If the password step fails, a non-secret activation marker
 * tied to the signed-in account lets the same user finish after a refresh; no
 * token and no hash is ever written anywhere.
 */

import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Truck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Smartphone,
} from "lucide-react";

type Phase =
  | "loading"
  | "no_token"
  | "needs_sign_in"
  | "form"
  | "submitting"
  | "success"
  | "error";

/** Supabase's own minimum is 6; 8 is the floor we ask for. */
const MIN_PASSWORD_LENGTH = 8;

/** Messages the user sees. Backend detail never reaches this map. */
const MESSAGES: Record<string, string> = {
  INVITATION_NOT_REDEEMABLE: "Invitation link is invalid or expired.",
  EMAIL_MISMATCH: "This invitation does not belong to this account.",
  DRIVER_ALREADY_BOUND: "This driver already has an account.",
  UNAUTHENTICATED: "Your session has expired. Please use the link again.",
  INVALID_REQUEST: "Invitation link is invalid or expired.",
  PASSWORD_FAILED: "Your password could not be set.",
  GENERIC: "Your invitation could not be completed.",
};

/** Reads `error` out of an Edge Function error response without trusting it. */
async function readFunctionError(err: unknown): Promise<string> {
  const ctx = (err as { context?: unknown }).context;
  if (ctx instanceof Response) {
    try {
      const parsed: unknown = await ctx.json();
      const code = (parsed as { error?: unknown }).error;
      if (typeof code === "string" && code in MESSAGES) return code;
    } catch {
      /* fall through to the generic message */
    }
  }
  return "GENERIC";
}

/**
 * Non-secret marker for "this signed-in account redeemed an invitation and has
 * not finished setting a password yet".
 *
 * It holds a user id and nothing else — no token, no hash, no credential of any
 * kind — and it grants nothing on its own: the password is always set through
 * supabase.auth.updateUser, which acts on the caller's own verified session and
 * can reach no other account. Forging the marker for someone else's id only
 * shows this form; the password change would still land on the forger's own
 * account. It lives in sessionStorage, so it dies with the tab, and it is
 * matched against the id of the account actually signed in, so a stale marker
 * cannot follow a different user.
 */
const ACTIVATION_KEY = "movido.activation.password_pending";

function readActivationMarker(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(ACTIVATION_KEY) === userId;
  } catch {
    return false;
  }
}

function writeActivationMarker(userId: string): void {
  try {
    window.sessionStorage.setItem(ACTIVATION_KEY, userId);
  } catch {
    /* a tab without storage simply loses the refresh recovery */
  }
}

function clearActivationMarker(): void {
  try {
    window.sessionStorage.removeItem(ACTIVATION_KEY);
  } catch {
    /* nothing to clean up */
  }
}

export default function AcceptInvitation() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  // The raw token: memory only, never state that renders and never storage.
  const tokenRef = useRef<string | null>(null);

  // Set once accept-invitation has accepted the token. The invitation is
  // single-use, so a second redemption attempt would be rejected; if only the
  // password step fails, the retry has to skip straight to it.
  const redeemedRef = useRef(false);

  // The signed-in account's id, for the activation marker and nothing else.
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    // Take the token out of the URL immediately, then rewrite the address bar
    // so it is not left in history or sent on as a referrer. Only the token
    // parameter is removed: the hash carries the implicit-flow session that
    // supabase-js still has to consume, and any other query parameter belongs
    // to whoever put it there.
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (token) {
      tokenRef.current = token;
      params.delete("token");
      const query = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
    }

    // Without a token there is one way forward: an invitation this account
    // already redeemed, whose password step did not finish. The marker says so;
    // the session says who is asking.
    const admit = (userId: string): Phase => {
      userIdRef.current = userId;
      if (token) return "form";
      if (readActivationMarker(userId)) {
        redeemedRef.current = true;
        return "form";
      }
      return "no_token";
    };

    // supabase-js picks the session out of the URL hash by itself; give it the
    // chance to finish, and listen in case it lands after this first check.
    const resolveSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      const user = data.session?.user;
      if (user?.email) {
        setEmail(user.email);
        setPhase(admit(user.id));
      } else {
        setPhase(token ? "needs_sign_in" : "no_token");
      }
    };

    void resolveSession();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user;
      if (user?.email) {
        setEmail(user.email);
        const next = admit(user.id);
        setPhase((current) =>
          (current === "needs_sign_in" || current === "loading") &&
          next === "form"
            ? "form"
            : current
        );
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < MIN_PASSWORD_LENGTH) {
      setMessage(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setMessage("The two passwords do not match.");
      return;
    }

    setMessage("");
    setPhase("submitting");

    // 1 — Redeem the invitation first. The function derives the caller from the
    //     JWT and the driver from the invitation; neither is sent from here.
    //     Nothing about the account changes until the backend has accepted the
    //     token, so an expired, used, or mismatched invitation leaves the
    //     password exactly as it was.
    if (!redeemedRef.current) {
      const token = tokenRef.current;
      if (!token) {
        setPhase("no_token");
        return;
      }

      const { error: fnErr } = await supabase.functions.invoke(
        "accept-invitation",
        { body: { token } },
      );

      if (fnErr) {
        const code = await readFunctionError(fnErr);
        setMessage(MESSAGES[code] ?? MESSAGES.GENERIC);
        setPhase("error");
        return;
      }

      // Redeemed, and the invitation is single-use: the token is spent and is
      // dropped here rather than held for a retry that could not succeed. The
      // marker takes its place so a refresh between here and the password step
      // can still be finished by this same account.
      redeemedRef.current = true;
      tokenRef.current = null;
      if (userIdRef.current) writeActivationMarker(userIdRef.current);
    }

    // 2 — Set the password on the account the session already belongs to. No
    //     signUp: the account exists, and signing up would create a second one.
    //     A failure here leaves the invitation redeemed, so the retry runs this
    //     step alone.
    const { error: pwErr } = await supabase.auth.updateUser({ password });
    if (pwErr) {
      setMessage(MESSAGES.PASSWORD_FAILED);
      setPhase("form");
      return;
    }

    // 3 — Confirm the account really is a driver now, reading only our own row.
    //     RLS (users_select_own) allows this and nothing wider.
    const { data: session } = await supabase.auth.getSession();
    const userId = session.session?.user?.id;
    if (userId) {
      const { data: profile } = await supabase
        .from("users")
        .select("role")
        .eq("id", userId)
        .maybeSingle();

      if (profile?.role !== "driver") {
        setMessage(MESSAGES.GENERIC);
        setPhase("error");
        return;
      }
    }

    clearActivationMarker();
    setPhase("success");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
          <Truck className="w-8 h-8 text-primary" />
        </div>

        {phase === "loading" && (
          <div className="text-center space-y-4">
            <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto" />
            <p className="text-muted-foreground text-sm">Checking your invitation…</p>
          </div>
        )}

        {phase === "no_token" && (
          <div className="text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
            <h2 className="text-xl font-bold">Invitation link is invalid</h2>
            <p className="text-muted-foreground text-sm">
              This link is missing its invitation code. Please open the link from
              your invitation email exactly as it was sent.
            </p>
          </div>
        )}

        {phase === "needs_sign_in" && (
          <div className="text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto" />
            <h2 className="text-xl font-bold">Sign in to continue</h2>
            <p className="text-muted-foreground text-sm">
              You already have a MOViDO account. Sign in with it, then open your
              invitation link again to finish setting up.
            </p>
            <Link href="/login">
              <Button className="w-full">Go to sign in</Button>
            </Link>
          </div>
        )}

        {(phase === "form" || phase === "submitting") && (
          <form onSubmit={submit} className="space-y-4">
            <div className="text-center space-y-2">
              <h2 className="text-xl font-bold">Set your password</h2>
              <p className="text-muted-foreground text-sm">
                Activating the account for <span className="font-medium">{email}</span>
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={phase === "submitting"}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                disabled={phase === "submitting"}
                required
              />
            </div>

            {message && (
              <p className="text-destructive text-sm text-center">{message}</p>
            )}

            <Button type="submit" className="w-full" disabled={phase === "submitting"}>
              {phase === "submitting" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Activating…
                </>
              ) : (
                "Activate my account"
              )}
            </Button>
          </form>
        )}

        {phase === "success" && (
          <div className="text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-primary mx-auto" />
            <h2 className="text-xl font-bold">Your account is ready</h2>
            <Smartphone className="w-6 h-6 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground text-sm">
              Open the MOViDO driver screen at movidologistics.uk/driver on your phone and sign in with{" "}
              <span className="font-medium">{email}</span> and the password you
              just set. The dispatch centre is for office staff, so there is
              nothing more to do here.
            </p>
          </div>
        )}

        {phase === "error" && (
          <div className="text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
            <h2 className="text-xl font-bold">Something went wrong</h2>
            <p className="text-muted-foreground text-sm">{message}</p>
            <p className="text-muted-foreground text-xs">
              If this keeps happening, ask your office to send a new invitation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
