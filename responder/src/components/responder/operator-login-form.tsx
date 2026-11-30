"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Radio,
  Shield,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import {
  clearOperatorSession,
  DEFAULT_OPERATOR_SESSION,
  readOperatorSession,
  saveOperatorSession,
} from "@/lib/responder-session";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ResponderOperatorSession,
  ResponderProfileRow,
  SafeZoneRow,
  SosCategory,
} from "@/lib/types";

interface OperatorLoginFormProps {
  safeZones: SafeZoneRow[];
}

function subscribeOperator(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("rakshak-operator-change", onStoreChange);
  return () => {
    window.removeEventListener("rakshak-operator-change", onStoreChange);
  };
}

function getOperatorSnapshot(): ResponderOperatorSession {
  return readOperatorSession();
}

function getServerOperatorSnapshot(): ResponderOperatorSession {
  return DEFAULT_OPERATOR_SESSION;
}

export function OperatorLoginForm({ safeZones }: OperatorLoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getServerOperatorSnapshot,
  );

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [operatorName, setOperatorName] = useState(current.operatorName);
  const [badgeId, setBadgeId] = useState(current.badgeId);
  const [unitCallsign, setUnitCallsign] = useState(current.unitCallsign);
  const [division, setDivision] = useState<SosCategory | "all">(
    current.division,
  );
  const [dispatchHub, setDispatchHub] = useState(
    current.dispatchHub ||
      safeZones[0]?.name ||
      DEFAULT_OPERATOR_SESSION.dispatchHub,
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleAuthSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const supabase = getSupabaseBrowserClient();

    try {
      const endpoint =
        mode === "signin" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "signin"
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              fullName: operatorName.trim() || email.trim(),
              badgeId: badgeId.trim() || copy.login.defaultBadge,
              unitCallsign:
                unitCallsign.trim() || DEFAULT_OPERATOR_SESSION.unitCallsign,
              division,
              dispatchHub:
                dispatchHub.trim() || DEFAULT_OPERATOR_SESSION.dispatchHub,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        data?: {
          profile: ResponderProfileRow;
          session: {
            access_token: string;
            refresh_token: string;
          } | null;
        };
      };

      if (!res.ok || !json.ok || !json.data) {
        await supabase.auth.signOut().catch(() => {});
        clearOperatorSession();
        setFeedback({
          type: "error",
          message: json.error ?? "Authentication failed.",
        });
        return;
      }

      if (json.data.session?.access_token && json.data.session?.refresh_token) {
        await supabase.auth.setSession({
          access_token: json.data.session.access_token,
          refresh_token: json.data.session.refresh_token,
        });
      }

      const profile = json.data.profile;
      saveOperatorSession({
        operatorName:
          profile.full_name || email.trim() || DEFAULT_OPERATOR_SESSION.operatorName,
        badgeId: profile.badge_id || DEFAULT_OPERATOR_SESSION.badgeId,
        unitCallsign:
          profile.unit_callsign || DEFAULT_OPERATOR_SESSION.unitCallsign,
        division: profile.division || "all",
        dispatchHub:
          profile.dispatch_hub || DEFAULT_OPERATOR_SESSION.dispatchHub,
        checkedInAt: new Date().toISOString(),
      });

      const nextParam = searchParams.get("next");
      const safeNext =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/";

      setFeedback({
        type: "success",
        message:
          mode === "signin"
            ? "Authenticated as authorized responder. Redirecting..."
            : "Responder account created. Redirecting...",
      });
      router.push(mode === "signin" ? safeNext : "/profile");
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Authentication error.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-2xl border border-border-default bg-surface p-6 shadow-layered-md sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-border-default pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-accent-primary">
              <Radio className="h-3.5 w-3.5" />
              Responder &amp; Admin Access Only
            </span>
            <h1 className="mt-3 text-h1 font-bold tracking-tight text-strong">
              {copy.login.title}
            </h1>
            <p className="mt-1.5 text-body-sm text-muted-ink">
              Sign in with authorized responder or admin credentials. Citizen accounts are strictly blocked from this portal.
            </p>
          </div>
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-strong text-surface sm:flex">
            <Shield className="h-6 w-6" />
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-surface-subtle p-1">
          {[
            { key: "signin" as const, label: "Sign In", icon: KeyRound },
            { key: "signup" as const, label: "Create Account", icon: UserPlus },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setMode(tab.key);
                  setFeedback(null);
                }}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === tab.key
                    ? "bg-surface text-strong shadow-sm"
                    : "text-muted-ink hover:text-strong"
                }`}
              >
                <Icon className="size-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {feedback ? (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-success-border bg-success-soft text-success"
                : "border-danger-border bg-danger-soft text-danger"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
        ) : null}

        <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="auth-email">Official Email</Label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="responder@rakshak.in"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
              />
            </div>

            {mode === "signup" ? (
              <div className="space-y-4 border-t border-border-default pt-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name">Full Name</Label>
                    <Input
                      id="signup-name"
                      value={operatorName}
                      onChange={(e) => setOperatorName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-badge">Badge ID</Label>
                    <Input
                      id="signup-badge"
                      value={badgeId}
                      onChange={(e) => setBadgeId(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-unit">Unit Callsign</Label>
                    <Input
                      id="signup-unit"
                      value={unitCallsign}
                      onChange={(e) => setUnitCallsign(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-division">Primary Division</Label>
                    <select
                      id="signup-division"
                      value={division}
                      onChange={(e) =>
                        setDivision(e.target.value as SosCategory | "all")
                      }
                      className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-strong"
                    >
                      <option value="all">All Divisions</option>
                      <option value="human">Human SOS</option>
                      <option value="animal">Animal Rescue</option>
                      <option value="fire">Fire &amp; Events</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-hub">Dispatch Hub</Label>
                  <Input
                    id="signup-hub"
                    value={dispatchHub}
                    onChange={(e) => setDispatchHub(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : null}

            <Button
              type="submit"
              disabled={busy}
              className="min-h-[44px] w-full"
            >
              {busy
                ? "Please wait..."
                : mode === "signin"
                  ? copy.login.submitLabel
                  : "Create Responder Account"}
              <ArrowRight className="ml-1 size-4" />
            </Button>
          </form>
      </div>
    </div>
  );
}
