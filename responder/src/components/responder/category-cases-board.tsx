"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  ExternalLink,
  Flame,
  FolderKanban,
  HeartPulse,
  MapPin,
  Mic,
  PawPrint,
  PhoneCall,
  Search,
  Video,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import {
  buildGoogleMapsUrl,
  formatDateTime,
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
  AiPriority,
  EnrichedSosCase,
  ResponderOperatorSession,
  Result,
  SosCaseRow,
  SosCaseStatus,
  SosCategory,
  SosMode,
} from "@/lib/types";

interface CategoryCasesBoardProps {
  category?: SosCategory;
  initialCases: EnrichedSosCase[];
  dataWarning?: string;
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

function getNextQuickAction(
  status: SosCaseStatus,
): { target: SosCaseStatus; label: string } | null {
  switch (status) {
    case "reported":
      return { target: "verified", label: "Verify" };
    case "verified":
      return { target: "dispatched", label: "Dispatch" };
    case "dispatched":
      return { target: "on_scene", label: "On Scene" };
    case "on_scene":
      return { target: "resolved", label: "Resolve" };
    case "resolved":
    case "cancelled":
      return null;
  }
}

export function CategoryCasesBoard({
  category,
  initialCases,
  dataWarning,
}: CategoryCasesBoardProps) {
  const router = useRouter();
  const operator = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getServerOperatorSnapshot,
  );

  const [liveCases, setLiveCases] = useState<EnrichedSosCase[] | null>(null);
  const cases = liveCases ?? initialCases;
  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState<"all" | SosCategory>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | AiPriority>("all");
  const [modeFilter, setModeFilter] = useState<"all" | SosMode>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | SosCaseStatus>("all");
  const [onlyWithMedia, setOnlyWithMedia] = useState(false);
  const [busyCaseCode, setBusyCaseCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const syncCases = useCallback(async () => {
    try {
      const qs = category ? `?category=${encodeURIComponent(category)}` : "";
      const res = await fetch(`/api/cases${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { cases?: EnrichedSosCase[] };
      };
      if (json.ok && json.data?.cases) {
        setLiveCases(json.data.cases);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [category]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`rakshak-division-${category ?? "all"}`)
      .on(
        "postgres_changes",
        category
          ? {
              event: "*",
              schema: "public",
              table: "sos_cases",
              filter: `category=eq.${category}`,
            }
          : {
              event: "*",
              schema: "public",
              table: "sos_cases",
            },
        () => {
          void syncCases();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "case_media" },
        () => {
          void syncCases();
        },
      )
      .subscribe();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncCases();
      }
    }, 3000);

    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [category, syncCases]);

  const counts = useMemo(() => {
    let critical = 0;
    let reported = 0;
    let dispatched = 0;
    for (const item of cases) {
      if (getEffectivePriority(item.sosCase) === "critical") critical += 1;
      if (item.sosCase.status === "reported") reported += 1;
      if (
        item.sosCase.status === "dispatched" ||
        item.sosCase.status === "on_scene"
      )
        dispatched += 1;
    }
    return {
      total: cases.length,
      critical,
      reported,
      dispatched,
    };
  }, [cases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((item) => {
      const c = item.sosCase;
      const prio = getEffectivePriority(c);

      if (!category && divisionFilter !== "all" && c.category !== divisionFilter) {
        return false;
      }
      if (priorityFilter !== "all" && prio !== priorityFilter) return false;
      if (modeFilter !== "all" && c.sos_mode !== modeFilter) return false;
      if (onlyWithMedia && item.mediaCount === 0) return false;

      if (statusFilter === "active") {
        if (c.status === "resolved" || c.status === "cancelled") return false;
      } else if (statusFilter !== "all" && c.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return [
        c.case_code,
        c.location_address,
        c.triage_summary,
        c.description ?? "",
        item.citizen?.full_name ?? "",
        item.citizen?.phone ?? "",
        item.primaryContact?.name ?? "",
        item.primaryContact?.phone ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [cases, category, divisionFilter, search, priorityFilter, modeFilter, statusFilter, onlyWithMedia]);

  async function handleQuickAction(
    e: React.MouseEvent,
    caseCode: string,
    targetStatus: SosCaseStatus,
  ) {
    e.stopPropagation();
    setBusyCaseCode(caseCode);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(caseCode)}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetStatus,
            responderUnit: operator.unitCallsign,
            dispatchCenter: operator.dispatchHub,
          }),
        },
      );
      const json = (await res.json()) as Result<SosCaseRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Status update failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `${caseCode} moved to ${copy.statuses[targetStatus]} and synced.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setBusyCaseCode(null);
    }
  }

  const DivisionIcon =
    category === "human"
      ? HeartPulse
      : category === "fire"
        ? Flame
        : category === "animal"
          ? PawPrint
          : FolderKanban;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      {/* Division Header */}
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-accent-primary">
              <DivisionIcon className="size-4" />
              {category ? `${copy.categories[category]} Division` : "All Emergency Divisions"}
            </div>
            <h1 className="mt-1 text-h1 font-bold tracking-tight text-strong">
              {category ? `${copy.categoryShort[category]} Operations` : "All SOS Cases"}
            </h1>
            <p className="mt-1 text-body-sm text-muted-ink">
              Click any row or cell to open complete case details, evidence gallery, map, AI reasoning, and dispatch controls.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl border border-border-default bg-canvas/70 px-3 py-2">
              <p className="font-heading text-xl font-bold text-strong">{counts.total}</p>
              <p className="text-[11px] text-subtle-ink">Total</p>
            </div>
            <div className="rounded-xl border border-danger-border bg-danger-soft/60 px-3 py-2">
              <p className="font-heading text-xl font-bold text-danger">{counts.critical}</p>
              <p className="text-[11px] text-danger">Critical</p>
            </div>
            <div className="rounded-xl border border-warning-border bg-warning-soft/60 px-3 py-2">
              <p className="font-heading text-xl font-bold text-warning">{counts.reported}</p>
              <p className="text-[11px] text-warning">New</p>
            </div>
            <div className="rounded-xl border border-info-border bg-info-soft/60 px-3 py-2">
              <p className="font-heading text-xl font-bold text-info">{counts.dispatched}</p>
              <p className="text-[11px] text-info">Active</p>
            </div>
          </div>
        </div>
      </section>

      {dataWarning ? (
        <div
          role="alert"
          className="rounded-xl border border-warning-border bg-warning-soft px-4 py-3 text-xs font-medium text-warning"
        >
          <strong>Database Access Notice:</strong> {dataWarning}
        </div>
      ) : null}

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

      {/* 1-Click Dynamic Filter Bar */}
      <section className="space-y-3 rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle-ink" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by case ID, citizen, trusted contact, or location..."
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "critical", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold ${
                  priorityFilter === p
                    ? "border-strong bg-strong text-surface"
                    : "border-border-default bg-canvas/50 text-strong hover:bg-surface-subtle"
                }`}
              >
                {p === "all" ? "All Impact" : copy.priorities[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border-default pt-3">
          {!category
            ? (["all", "human", "animal", "fire"] as const).map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => setDivisionFilter(div)}
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${
                    divisionFilter === div
                      ? "border-strong bg-strong text-surface"
                      : "border-border-default bg-surface text-muted-ink hover:text-strong"
                  }`}
                >
                  {div === "all" ? "All Divisions" : copy.categoryShort[div]}
                </button>
              ))
            : null}
          {(["all", "self", "third_person"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold ${
                modeFilter === m
                  ? "bg-accent-primary text-accent-primary-foreground"
                  : "bg-surface-subtle text-muted-ink hover:text-strong"
              }`}
            >
              {m === "all"
                ? "All SOS Modes"
                : m === "self"
                  ? "Self SOS"
                  : "3rd-Party SOS"}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setOnlyWithMedia((v) => !v)}
            className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${
              onlyWithMedia
                ? "border-info bg-info-soft text-info"
                : "border-border-default bg-surface text-muted-ink hover:text-strong"
            }`}
          >
            With Evidence Only
          </button>

          <select
            aria-label="Filter by case status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "active" | SosCaseStatus)
            }
            className="ml-auto min-h-[36px] rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-strong"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="reported">Reported</option>
            <option value="verified">Verified</option>
            <option value="dispatched">Dispatched</option>
            <option value="on_scene">On Scene</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </section>

      {/* Categorized Table (Desktop) / Cards (Mobile) */}
      <section className="overflow-hidden rounded-2xl border border-border-default bg-surface shadow-layered-sm">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-ink">
            No {category ? copy.categoryShort[category] : "SOS"} cases match your selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-default bg-canvas/80 text-[11px] font-bold uppercase tracking-wider text-subtle-ink">
                  <th className="px-4 py-3.5">{copy.tableHeaders.caseInfo}</th>
                  {!category ? (
                    <th className="px-4 py-3.5">{copy.tableHeaders.division}</th>
                  ) : null}
                  <th className="px-4 py-3.5">{copy.tableHeaders.status}</th>
                  <th className="px-4 py-3.5">{copy.tableHeaders.impact}</th>
                  <th className="px-4 py-3.5">{copy.tableHeaders.location}</th>
                  <th className="px-4 py-3.5">{copy.tableHeaders.dateTime}</th>
                  <th className="px-4 py-3.5">{copy.tableHeaders.contact}</th>
                  <th className="px-4 py-3.5">{copy.tableHeaders.evidence}</th>
                  <th className="px-4 py-3.5 text-right">{copy.tableHeaders.action}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {filtered.map((entry) => {
                  const { sosCase, citizen, primaryContact, mediaBreakdown } =
                    entry;
                  const prio = getEffectivePriority(sosCase);
                  const quickAction = getNextQuickAction(sosCase.status);
                  const mapsUrl = buildGoogleMapsUrl(
                    sosCase.latitude,
                    sosCase.longitude,
                    sosCase.location_address,
                  );

                  return (
                    <tr
                      key={sosCase.id}
                      onClick={() =>
                        router.push(
                          `/cases/${encodeURIComponent(sosCase.case_code)}`,
                        )
                      }
                      className="cursor-pointer transition-colors hover:bg-surface-subtle/50"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono text-xs font-bold text-strong">
                          {sosCase.case_code}
                        </p>
                        <span className="mt-1 inline-block rounded bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold text-strong">
                          {sosCase.sos_mode === "self"
                            ? "Self SOS"
                            : "3rd-Party SOS"}
                        </span>
                      </td>

                      {!category ? (
                        <td className="px-4 py-3.5 align-top">
                          <Badge variant="outline">
                            {copy.categoryShort[sosCase.category]}
                          </Badge>
                        </td>
                      ) : null}

                      <td className="px-4 py-3.5 align-top">
                        <Badge variant={getStatusBadgeVariant(sosCase.status)}>
                          {copy.statuses[sosCase.status]}
                        </Badge>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <Badge variant={getPriorityBadgeVariant(prio)}>
                          {copy.priorities[prio]}
                        </Badge>
                        {typeof sosCase.ai_confidence === "number" ? (
                          <p className="mt-1 font-mono text-[11px] text-subtle-ink">
                            {Math.round(sosCase.ai_confidence * 100)}% AI conf
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-subtle-ink">
                            AI-Suggested
                          </p>
                        )}
                      </td>

                      <td className="max-w-[230px] px-4 py-3.5 align-top">
                        <p className="line-clamp-2 font-medium text-strong">
                          {sosCase.location_address}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-semibold text-accent-primary hover:underline"
                          >
                            <MapPin className="size-3" />
                            Maps
                            <ExternalLink className="size-2.5" />
                          </a>
                          <span className="font-mono text-[11px] text-subtle-ink">
                            {sosCase.distance_km.toFixed(1)} km · {sosCase.eta_minutes}m
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <p className="font-semibold text-strong">
                          {formatDateTime(sosCase.created_at)}
                        </p>
                        <p className="font-mono text-[11px] text-subtle-ink">
                          {formatRelativeTime(sosCase.created_at)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-strong">
                          {citizen?.full_name ?? "Verified Citizen"}
                          {citizen?.blood_group ? (
                            <span className="ml-1.5 rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-primary">
                              {citizen.blood_group}
                            </span>
                          ) : null}
                        </p>
                        {primaryContact ? (
                          <a
                            href={`tel:${primaryContact.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-accent-primary hover:underline"
                          >
                            <PhoneCall className="size-3" />
                            {primaryContact.name} ({primaryContact.phone})
                          </a>
                        ) : (
                          <p className="mt-0.5 text-[11px] text-subtle-ink">
                            No trusted contact listed
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-strong">
                          <span title="Photos" className="inline-flex items-center gap-1">
                            <Camera className="size-3.5 text-subtle-ink" />
                            {mediaBreakdown.image}
                          </span>
                          <span title="Videos" className="inline-flex items-center gap-1">
                            <Video className="size-3.5 text-subtle-ink" />
                            {mediaBreakdown.video}
                          </span>
                          <span title="Audio" className="inline-flex items-center gap-1">
                            <Mic className="size-3.5 text-subtle-ink" />
                            {mediaBreakdown.audio}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right align-top">
                        {quickAction ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyCaseCode === sosCase.case_code}
                            onClick={(e) =>
                              handleQuickAction(
                                e,
                                sosCase.case_code,
                                quickAction.target,
                              )
                            }
                            className="min-h-[38px]"
                          >
                            {busyCaseCode === sosCase.case_code
                              ? "..."
                              : quickAction.label}
                          </Button>
                        ) : (
                          <span className="font-mono text-[11px] text-subtle-ink">
                            Closed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
