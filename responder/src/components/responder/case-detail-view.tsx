"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileAudio,
  FileImage,
  FileVideo,
  Heart,
  MapPin,
  PhoneCall,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { TacticalMap } from "@/components/map/tactical-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import {
  buildGoogleMapsUrl,
  formatRelativeTime,
  getEffectivePriority,
  getPriorityBadgeVariant,
  getStatusBadgeVariant,
} from "@/lib/geo";
import {
  DEFAULT_OPERATOR_SESSION,
  readOperatorSession,
} from "@/lib/responder-session";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  CaseMediaRow,
  FullCaseBundle,
  ResponderOperatorSession,
  Result,
  SosCaseRow,
  SosCaseStatus,
} from "@/lib/types";

interface CaseDetailViewProps {
  bundle: FullCaseBundle;
}

const ALL_STATUSES: SosCaseStatus[] = [
  "reported",
  "verified",
  "dispatched",
  "on_scene",
  "resolved",
  "cancelled",
];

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

export function CaseDetailView({ bundle }: CaseDetailViewProps) {
  const router = useRouter();
  const operator = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getServerOperatorSnapshot,
  );

  const { sosCase, citizen, contacts, permissions, timeline, media, nearestSafeZones } =
    bundle;

  const [draftStatus, setDraftStatus] = useState<SosCaseStatus | null>(null);
  const [draftUnit, setDraftUnit] = useState<string | null>(null);
  const [draftCenter, setDraftCenter] = useState<string | null>(null);
  const [draftEta, setDraftEta] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const targetStatus = draftStatus ?? sosCase.status;
  const responderUnit =
    draftUnit ?? (sosCase.responder_unit || operator.unitCallsign);
  const dispatchCenter =
    draftCenter ?? (sosCase.dispatch_center || operator.dispatchHub);
  const etaMinutes = draftEta ?? String(sosCase.eta_minutes);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`rakshak-case-${sosCase.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sos_cases",
          filter: `id=eq.${sosCase.id}`,
        },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "case_timeline_events",
          filter: `case_id=eq.${sosCase.id}`,
        },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "case_media",
          filter: `case_id=eq.${sosCase.id}`,
        },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router, sosCase.id]);

  async function handleTransitionSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const parsedEta = Number.parseInt(etaMinutes, 10);
    try {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(sosCase.case_code)}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetStatus,
            responderUnit: responderUnit.trim(),
            dispatchCenter: dispatchCenter.trim(),
            etaMinutes: Number.isFinite(parsedEta) && parsedEta >= 0 ? parsedEta : 0,
            note: note.trim() || undefined,
          }),
        },
      );
      const json = (await res.json()) as Result<SosCaseRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Transition update failed.",
        });
        return;
      }
      setNote("");
      setDraftStatus(null);
      setDraftUnit(null);
      setDraftCenter(null);
      setDraftEta(null);
      setFeedback({
        type: "success",
        message: `Case updated to ${copy.statuses[targetStatus]} and timeline synced.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Network error updating case.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMediaUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(
        `/api/cases/${encodeURIComponent(sosCase.case_code)}/media`,
        {
          method: "POST",
          body: formData,
        },
      );
      const json = (await res.json()) as Result<CaseMediaRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Media upload failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Uploaded ${json.data.file_name} to sos-media storage.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const mapsUrl = buildGoogleMapsUrl(
    sosCase.latitude,
    sosCase.longitude,
    sosCase.location_address,
  );
  const effectivePriority = getEffectivePriority(sosCase);
  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  async function handleRunLocalAi() {
    setAiRunning(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseCode: sosCase.case_code }),
      });
      const json = (await res.json()) as Result<{ analyzedCount: number }>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Local AI analysis failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: "Cactus Mirage + Laya local AI analysis updated and synced.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Local AI sidecar error.",
      });
    } finally {
      setAiRunning(false);
    }
  }

  async function handleCopyMapsLink() {
    try {
      await navigator.clipboard.writeText(mapsUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${sosCase.category}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-3.5 text-sm font-semibold text-strong hover:bg-surface-subtle"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {copy.categoryShort[sosCase.category]}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopyMapsLink}
            className="min-h-[44px]"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedLink ? "Live Link Copied" : "Copy Live Link"}
          </Button>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-strong px-4 text-xs font-semibold text-surface hover:bg-strong/90"
          >
            Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Incident Header Card */}
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-lg bg-strong px-3 py-1 font-mono text-sm font-bold text-surface">
            {sosCase.case_code}
          </span>
          <Badge variant={getStatusBadgeVariant(sosCase.status)}>
            {copy.statuses[sosCase.status]}
          </Badge>
          <Badge variant="outline">{copy.categories[sosCase.category]}</Badge>
          <Badge variant="secondary">
            {sosCase.sos_mode === "self"
              ? "Self Triggered SOS"
              : "Third-Person Bystander Report"}
          </Badge>
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-xs text-subtle-ink">
            <Clock className="h-3.5 w-3.5" />
            Reported {formatRelativeTime(sosCase.created_at)}
          </span>
        </div>

        <h1 className="mt-4 text-h1 font-bold tracking-tight text-strong">
          {sosCase.triage_summary}
        </h1>
        {sosCase.description ? (
          <p className="mt-2 max-w-3xl text-body text-muted-ink">
            {sosCase.description}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-strong">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <MapPin className="h-4 w-4 text-accent-primary" />
            {sosCase.location_address}
          </span>
          {sosCase.latitude !== null && sosCase.longitude !== null ? (
            <span className="font-mono text-xs text-subtle-ink">
              GPS {sosCase.latitude.toFixed(5)}, {sosCase.longitude.toFixed(5)}{" "}
              (±{Math.round(sosCase.accuracy_meters ?? 5)}m)
            </span>
          ) : null}
        </div>

        {sosCase.quick_tags && sosCase.quick_tags.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {sosCase.quick_tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-border-default bg-canvas px-2.5 py-1 text-xs font-semibold text-strong"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-body-sm font-medium ${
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: AI Advisory, Map, Transition Control, 5-Stage Protocol, Evidence */}
        <div className="space-y-6 lg:col-span-7">
          {/* Local AI Advisory Card (Cactus Mirage + Laya) */}
          <section className="rounded-2xl border border-info-border bg-info-soft/45 p-5 shadow-layered-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-info" />
                <h2 className="text-h3 font-bold text-strong">
                  AI-Suggested Triage (Cactus Mirage + Laya)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={getPriorityBadgeVariant(effectivePriority)}>
                  AI-Suggested: {copy.priorities[effectivePriority]}
                </Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={aiRunning}
                  onClick={handleRunLocalAi}
                  className="min-h-[38px]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-info" />
                  {aiRunning ? "Analyzing..." : "Re-run Local AI"}
                </Button>
              </div>
            </div>

            <div className="mt-3 space-y-2 text-xs text-strong">
              <p>
                <strong>Recommended Division:</strong>{" "}
                {copy.categoryShort[sosCase.ai_category ?? sosCase.category]}
                {typeof sosCase.ai_confidence === "number"
                  ? ` · Confidence ${Math.round(sosCase.ai_confidence * 100)}%`
                  : ""}
              </p>
              {sosCase.ai_vision_summary ? (
                <p className="rounded-lg bg-surface/80 p-2.5">
                  <strong>Mirage Vision Analysis:</strong> {sosCase.ai_vision_summary}
                </p>
              ) : null}
              {sosCase.ai_reasoning ? (
                <p className="rounded-lg bg-surface/80 p-2.5">
                  <strong>Laya Routing Reasoning:</strong> {sosCase.ai_reasoning}
                </p>
              ) : (
                <p className="text-muted-ink">
                  Click &ldquo;Re-run Local AI&rdquo; to process description, distance, and media through local Cactus Mirage + Laya models.
                </p>
              )}
              <p className="text-[11px] text-subtle-ink">
                {copy.dashboard.aiAdvisoryNotice}
              </p>
            </div>
          </section>

          {/* Tactical Incident Map */}
          <section className="rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-h3 font-bold text-strong">
                Live Incident Map &amp; Nearby Hubs
              </h2>
              <span className="font-mono text-xs text-subtle-ink">
                Distance {sosCase.distance_km.toFixed(1)} km · ETA{" "}
                {sosCase.eta_minutes}m
              </span>
            </div>
            {googleMapsApiKey &&
            sosCase.latitude !== null &&
            sosCase.longitude !== null ? (
              <iframe
                title="Google Maps Incident Location"
                src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleMapsApiKey)}&q=${sosCase.latitude},${sosCase.longitude}&zoom=15`}
                className="h-[320px] w-full rounded-xl border border-border-default"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <TacticalMap
                cases={[sosCase]}
                safeZones={nearestSafeZones}
                focusLat={sosCase.latitude}
                focusLng={sosCase.longitude}
                zoom={13.5}
                heightClassName="h-[320px]"
              />
            )}
          </section>

          {/* 5-Stage Protocol Timeline & Transition Editor */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
            <h2 className="text-h3 font-bold text-strong">
              5-Stage Response Protocol & Dispatch Control
            </h2>
            <p className="mt-1 text-body-sm text-muted-ink">
              Every state transition updates{" "}
              <code className="rounded bg-surface-subtle px-1 py-0.5 font-mono text-xs">
                sos_cases
              </code>{" "}
              and synchronizes{" "}
              <code className="rounded bg-surface-subtle px-1 py-0.5 font-mono text-xs">
                case_timeline_events
              </code>{" "}
              in real time for the citizen app.
            </p>

            {/* Stepper */}
            <ol className="mt-5 space-y-3">
              {timeline.map((step) => (
                <li
                  key={step.id}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                    step.status === "completed"
                      ? "border-success-border bg-success-soft/50"
                      : step.status === "active"
                        ? "border-accent-border bg-accent-soft/60"
                        : "border-border-default bg-canvas/50"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                      step.status === "completed"
                        ? "bg-success text-white"
                        : step.status === "active"
                          ? "bg-accent-primary text-white"
                          : "bg-surface-subtle text-subtle-ink"
                    }`}
                  >
                    {step.status === "completed" ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      step.step_index
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-strong">
                        {step.title}
                      </p>
                      <span className="font-mono text-[11px] uppercase text-subtle-ink">
                        {step.occurred_at
                          ? new Date(step.occurred_at).toLocaleTimeString()
                          : step.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-ink">
                      {step.subtitle}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            {/* Update Form */}
            <form
              onSubmit={handleTransitionSubmit}
              className="mt-6 space-y-4 border-t border-border-default pt-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="status-select">Next Case Status</Label>
                  <select
                    id="status-select"
                    value={targetStatus}
                    onChange={(e) =>
                      setDraftStatus(e.target.value as SosCaseStatus)
                    }
                    className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 text-body-sm font-semibold text-strong"
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {copy.statuses[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="eta-input">Updated ETA (Minutes)</Label>
                  <Input
                    id="eta-input"
                    type="number"
                    min={0}
                    max={180}
                    value={etaMinutes}
                    onChange={(e) => setDraftEta(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="unit-input">Assigned Responder Unit</Label>
                  <Input
                    id="unit-input"
                    value={responderUnit}
                    onChange={(e) => setDraftUnit(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hub-input">Dispatch Hub / Safe Zone</Label>
                  <Input
                    id="hub-input"
                    value={dispatchCenter}
                    onChange={(e) => setDraftCenter(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dispatch-note">
                  Operator Dispatch Note (Optional)
                </Label>
                <Textarea
                  id="dispatch-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. ALS ambulance dispatched via Outer Ring Road, family notified."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDraftUnit(operator.unitCallsign);
                    setDraftCenter(operator.dispatchHub);
                  }}
                >
                  Use My Active Unit ({operator.badgeId})
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? "Saving Transition..."
                    : "Save Status & Update Timeline"}
                </Button>
              </div>
            </form>
          </section>

          {/* Evidence Gallery & Field Upload */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-h3 font-bold text-strong">
                  Field Evidence & Citizen Media ({media.length})
                </h2>
                <p className="text-xs text-muted-ink">
                  Audio clips, photos, and videos synced via Supabase Storage
                  bucket <code className="font-mono">sos-media</code>.
                </p>
              </div>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-canvas px-3.5 text-xs font-semibold text-strong hover:bg-surface-subtle">
                <Upload className="h-4 w-4 text-accent-primary" />
                {uploading ? "Uploading..." : "Attach Field Media"}
                <input
                  type="file"
                  accept="image/*,audio/*,video/*"
                  onChange={handleMediaUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>

            {media.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-border-default bg-canvas/50 p-5 text-center text-xs text-muted-ink">
                No audio, photo, or video attachments have been uploaded for
                this SOS alert yet.
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {media.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-border-default bg-canvas/50 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-strong">
                        {item.media_type === "audio" ? (
                          <FileAudio className="h-4 w-4 text-accent-primary" />
                        ) : item.media_type === "video" ? (
                          <FileVideo className="h-4 w-4 text-info" />
                        ) : (
                          <FileImage className="h-4 w-4 text-success" />
                        )}
                        <span className="truncate">{item.file_name}</span>
                      </span>
                      <a
                        href={item.public_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[11px] font-semibold text-accent-primary hover:underline"
                      >
                        Open
                      </a>
                    </div>

                    {item.media_type === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.public_url}
                        alt={item.file_name}
                        className="h-40 w-full rounded-lg object-cover"
                      />
                    ) : null}

                    {item.media_type === "audio" ? (
                      <audio
                        controls
                        src={item.public_url}
                        className="w-full"
                      />
                    ) : null}

                    {item.media_type === "video" ? (
                      <video
                        controls
                        src={item.public_url}
                        className="h-40 w-full rounded-lg bg-black object-cover"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Medical Profile, Trusted Contacts, Nearest Safe Zones, Permissions */}
        <aside className="space-y-6 lg:col-span-5">
          {/* Citizen Medical Profile */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
                <Heart className="h-5 w-5 text-accent-primary" />
                Citizen Medical Profile
              </h2>
              {citizen?.blood_group ? (
                <span className="rounded-lg bg-accent-primary px-2.5 py-1 font-mono text-xs font-bold text-white">
                  {citizen.blood_group}
                </span>
              ) : null}
            </div>

            {citizen ? (
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">Full Name</dt>
                  <dd className="font-semibold text-strong">
                    {citizen.full_name}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">Phone</dt>
                  <dd>
                    <a
                      href={`tel:${citizen.phone}`}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-accent-primary hover:underline"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      {citizen.phone}
                    </a>
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">City / Home</dt>
                  <dd className="text-right text-strong">
                    {citizen.city || "N/A"}
                    {citizen.pincode ? ` (${citizen.pincode})` : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">Allergies</dt>
                  <dd className="text-right font-medium text-danger">
                    {citizen.allergies || "None declared"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">Medications</dt>
                  <dd className="text-right text-strong">
                    {citizen.medications || "None declared"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-border-default pb-2">
                  <dt className="text-subtle-ink">Conditions</dt>
                  <dd className="text-right text-strong">
                    {citizen.medical_conditions || "None declared"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-subtle-ink">Organ Donor</dt>
                  <dd className="font-semibold text-strong">
                    {citizen.organ_donor ? "Yes (Registered)" : "No / Unspecified"}
                  </dd>
                </div>
                {citizen.emergency_notes ? (
                  <div className="mt-2 rounded-xl border border-warning-border bg-warning-soft p-3 text-xs text-warning">
                    <p className="font-bold">Citizen Emergency Note:</p>
                    <p className="mt-1">{citizen.emergency_notes}</p>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mt-3 text-sm text-muted-ink">
                No citizen profile matched this alert.
              </p>
            )}
          </section>

          {/* Trusted Family Circle */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
              <Users className="h-5 w-5 text-accent-primary" />
              Trusted Family Contacts ({contacts.length})
            </h2>
            {contacts.length === 0 ? (
              <p className="mt-3 text-xs text-muted-ink">
                No trusted contacts saved on citizen profile.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border-default bg-canvas/60 p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-strong">
                          {contact.name}
                        </p>
                        {contact.is_primary ? (
                          <Badge variant="danger">Primary</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-subtle-ink">
                        {contact.relation} ·{" "}
                        {contact.notify_on_sos
                          ? "Auto-notified on SOS"
                          : "Manual call only"}
                      </p>
                    </div>
                    <a
                      href={`tel:${contact.phone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-strong px-3 font-mono text-xs font-semibold text-surface hover:bg-strong/90"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Nearest Safe Zones */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
                <ShieldAlert className="h-5 w-5 text-accent-primary" />
                Nearest Dispatch Safe Zones
              </h2>
              <Link
                href="/safe-zones"
                className="text-xs font-semibold text-accent-primary hover:underline"
              >
                Full Directory
              </Link>
            </div>
            <ul className="mt-4 space-y-2.5">
              {nearestSafeZones.slice(0, 5).map((zone) => (
                <li
                  key={zone.id}
                  className="rounded-xl border border-border-default bg-canvas/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-strong">
                        {zone.name}
                      </p>
                      <p className="text-xs text-subtle-ink">
                        {copy.zoneTypes[zone.zone_type]} · {zone.city}
                        {zone.distanceKm !== null
                          ? ` · ${zone.distanceKm.toFixed(1)} km away`
                          : ""}
                      </p>
                    </div>
                    <Badge variant={zone.open_24_7 ? "success" : "secondary"}>
                      {zone.open_24_7 ? "24/7" : "Scheduled"}
                    </Badge>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <a
                      href={`tel:${zone.phone}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 font-mono text-xs font-semibold text-strong hover:bg-surface-subtle"
                    >
                      <PhoneCall className="h-3 w-3 text-accent-primary" />
                      {zone.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() => setDraftCenter(zone.name)}
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-semibold text-strong hover:bg-surface-subtle"
                    >
                      Assign as Dispatch Hub
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Device Permissions Matrix */}
          <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
            <h2 className="flex items-center gap-2 text-h3 font-bold text-strong">
              <Smartphone className="h-5 w-5 text-accent-primary" />
              Citizen Device Sensor Readiness ({permissions.length})
            </h2>
            {permissions.length === 0 ? (
              <p className="mt-3 text-xs text-muted-ink">
                No Android manifest telemetry recorded for this profile.
              </p>
            ) : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {permissions.map((perm) => (
                  <li
                    key={perm.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border-default bg-canvas/40 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-strong">
                      {perm.label}
                    </span>
                    {perm.granted ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
