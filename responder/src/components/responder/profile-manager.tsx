"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  KeyRound,
  LogOut,
  Save,
  Trash2,
  UserCircle2,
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
import type { Result, SosCategory } from "@/lib/types";

export function ProfileManager() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string>("");

  const [fullName, setFullName] = useState("");
  const [badgeId, setBadgeId] = useState("");
  const [unitCallsign, setUnitCallsign] = useState("");
  const [division, setDivision] = useState<SosCategory | "all">("all");
  const [dispatchHub, setDispatchHub] = useState("");
  const [phone, setPhone] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const localSession = readOperatorSession();

    async function loadProfile() {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        setUserId(data.user.id);
        setEmail(data.user.email ?? "");

        const { data: profile } = await supabase
          .from("responder_profiles")
          .select("*")
          .eq("id", data.user.id)
          .maybeSingle();

        setFullName(profile?.full_name || localSession.operatorName);
        setBadgeId(profile?.badge_id || localSession.badgeId);
        setUnitCallsign(profile?.unit_callsign || localSession.unitCallsign);
        setDivision(
          (profile?.division as SosCategory | "all") || localSession.division,
        );
        setDispatchHub(profile?.dispatch_hub || localSession.dispatchHub);
        setPhone(profile?.phone || "");
        setLoading(false);
        return;
      }

      const meRes = await fetch("/api/auth/me", { cache: "no-store" }).catch(
        () => null,
      );
      if (meRes?.ok) {
        const json = (await meRes.json()) as {
          ok?: boolean;
          data?: {
            user?: { id: string; email?: string };
            profile?: {
              full_name?: string;
              badge_id?: string;
              unit_callsign?: string;
              division?: SosCategory | "all";
              dispatch_hub?: string;
              phone?: string | null;
            };
          };
        };
        if (json.ok && json.data?.user) {
          setUserId(json.data.user.id);
          setEmail(json.data.user.email ?? "");
          setFullName(json.data.profile?.full_name || localSession.operatorName);
          setBadgeId(json.data.profile?.badge_id || localSession.badgeId);
          setUnitCallsign(
            json.data.profile?.unit_callsign || localSession.unitCallsign,
          );
          setDivision(json.data.profile?.division || localSession.division);
          setDispatchHub(
            json.data.profile?.dispatch_hub || localSession.dispatchHub,
          );
          setPhone(json.data.profile?.phone || "");
        }
      }
      setLoading(false);
    }

    void loadProfile();
  }, []);

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!userId) return;
    setSavingProfile(true);
    setFeedback(null);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from("responder_profiles").upsert({
        id: userId,
        email,
        full_name: fullName.trim(),
        badge_id: badgeId.trim(),
        unit_callsign: unitCallsign.trim(),
        division,
        dispatch_hub: dispatchHub.trim(),
        phone: phone.trim() || null,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        setFeedback({ type: "error", message: error.message });
        return;
      }

      saveOperatorSession({
        operatorName: fullName.trim() || DEFAULT_OPERATOR_SESSION.operatorName,
        badgeId: badgeId.trim() || DEFAULT_OPERATOR_SESSION.badgeId,
        unitCallsign:
          unitCallsign.trim() || DEFAULT_OPERATOR_SESSION.unitCallsign,
        division,
        dispatchHub: dispatchHub.trim() || DEFAULT_OPERATOR_SESSION.dispatchHub,
        checkedInAt: new Date().toISOString(),
      });

      setFeedback({
        type: "success",
        message: "Responder profile updated in Supabase.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      setFeedback({
        type: "error",
        message: "Password must be at least 6 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: "error", message: "Passwords do not match." });
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setFeedback({ type: "error", message: error.message });
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        message: "Password updated successfully.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update password.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLogout() {
    const supabase = getSupabaseBrowserClient();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await supabase.auth.signOut().catch(() => {});
    clearOperatorSession();
    router.push("/login");
    router.refresh();
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== "DELETE") {
      setFeedback({
        type: "error",
        message: 'Type "DELETE" to confirm account deletion.',
      });
      return;
    }

    setDeleting(true);
    setFeedback(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setFeedback({ type: "error", message: "Active session not found." });
        return;
      }

      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const json = (await res.json()) as Result<{ deletedUserId: string }>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Could not delete account.",
        });
        return;
      }

      await supabase.auth.signOut();
      clearOperatorSession();
      router.push("/login");
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Account deletion failed.",
      });
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted-ink">
        Loading responder profile...
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-2xl border border-border-default bg-surface p-8 shadow-layered-sm">
          <UserCircle2 className="mx-auto size-12 text-accent-primary" />
          <h1 className="mt-3 text-h2 font-bold text-strong">
            Sign In Required
          </h1>
          <p className="mt-2 text-body-sm text-muted-ink">
            Sign in with your responder email and password to update your profile, change password, or manage your account.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-strong px-5 text-sm font-semibold text-surface"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-accent-primary">
            Signed in as {email}
          </p>
          <h1 className="mt-1 text-h1 font-bold tracking-tight text-strong">
            {copy.profile.title}
          </h1>
          <p className="mt-1 text-body-sm text-muted-ink">
            {copy.profile.subtitle}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleLogout}
          className="min-h-[44px]"
        >
          <LogOut className="size-4" />
          Log Out
        </Button>
      </section>

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-success-border bg-success-soft text-success"
              : "border-danger-border bg-danger-soft text-danger"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details */}
        <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
          <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
            <UserCircle2 className="size-5 text-accent-primary" />
            Operator Profile Details
          </h2>
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="prof-name">Full Name</Label>
              <Input
                id="prof-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="prof-badge">Badge ID</Label>
                <Input
                  id="prof-badge"
                  value={badgeId}
                  onChange={(e) => setBadgeId(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prof-phone">Phone</Label>
                <Input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91..."
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="prof-unit">Unit Callsign</Label>
              <Input
                id="prof-unit"
                value={unitCallsign}
                onChange={(e) => setUnitCallsign(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="prof-division">Division</Label>
                <select
                  id="prof-division"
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
              <div className="space-y-1">
                <Label htmlFor="prof-hub">Dispatch Hub</Label>
                <Input
                  id="prof-hub"
                  value={dispatchHub}
                  onChange={(e) => setDispatchHub(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] w-full"
            >
              <Save className="size-4" />
              {savingProfile ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </section>

        {/* Password & Danger Zone */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
              <KeyRound className="size-5 text-info" />
              Change Password
            </h2>
            <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
              <div className="space-y-1">
                <Label htmlFor="new-pass">New Password</Label>
                <Input
                  id="new-pass"
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="confirm-pass">Confirm Password</Label>
                <Input
                  id="confirm-pass"
                  type="password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                variant="dark"
                disabled={savingPassword}
                className="min-h-[44px] w-full"
              >
                {savingPassword ? "Updating..." : "Update Password"}
              </Button>
            </form>
          </section>

          <section className="rounded-2xl border border-danger-border bg-danger-soft/40 p-5 shadow-layered-sm">
            <h2 className="flex items-center gap-2 text-h3 font-bold text-danger">
              <AlertTriangle className="size-5" />
              Delete Account
            </h2>
            <p className="mt-1.5 text-xs text-muted-ink">
              Permanently deletes your responder profile and Supabase auth user. Type{" "}
              <code className="font-mono font-bold">DELETE</code> below to confirm.
            </p>
            <div className="mt-3 flex gap-2">
              <Input
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="Type DELETE"
                aria-label="Confirm account deletion"
              />
              <Button
                type="button"
                variant="default"
                disabled={deleting || deleteConfirm !== "DELETE"}
                onClick={handleDeleteAccount}
                className="min-h-[44px] shrink-0"
              >
                <Trash2 className="size-4" />
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
