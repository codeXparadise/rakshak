"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import {
  DEFAULT_OPERATOR_SESSION,
  readOperatorSession,
} from "@/lib/responder-session";
import type {
  ResponderOperatorSession,
  Result,
  SafeZoneRow,
  SafeZoneType,
  SosCaseRow,
  SosCategory,
} from "@/lib/types";

interface BackOfficeConsoleProps {
  initialZones: SafeZoneRow[];
  pendingAiCount: number;
  totalCasesCount: number;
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

export function BackOfficeConsole({
  initialZones,
  pendingAiCount,
  totalCasesCount,
}: BackOfficeConsoleProps) {
  const router = useRouter();
  const operator = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getServerOperatorSnapshot,
  );

  const [aiStatus, setAiStatus] = useState<{
    online: boolean;
    sidecarUrl?: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [drillCategory, setDrillCategory] = useState<SosCategory>("human");
  const [drillPending, setDrillPending] = useState(false);

  const [zones, setZones] = useState<SafeZoneRow[]>(initialZones);
  const [name, setName] = useState("");
  const [zoneType, setZoneType] = useState<SafeZoneType>("hospital");
  const [city, setCity] = useState("New Delhi");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [lat, setLat] = useState("28.6139");
  const [lng, setLng] = useState("77.2090");
  const [capacity, setCapacity] = useState("24/7 Emergency Ready");
  const [zoneSubmitting, setZoneSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function checkAiHealth() {
    try {
      const res = await fetch("/api/ai/triage");
      const json = (await res.json()) as {
        ok: boolean;
        data?: { online: boolean; sidecarUrl?: string };
      };
      setAiStatus(json.data ?? { online: false });
    } catch {
      setAiStatus({ online: false });
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/ai/triage")
      .then((res) => res.json())
      .then((json: { ok: boolean; data?: { online: boolean; sidecarUrl?: string } }) => {
        if (active) setAiStatus(json.data ?? { online: false });
      })
      .catch(() => {
        if (active) setAiStatus({ online: false });
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunBatchTriage() {
    setAiBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runPending: true }),
      });
      const json = (await res.json()) as Result<{ analyzedCount: number }>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Batch AI triage failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Local AI analyzed ${json.data.analyzedCount} pending SOS case(s).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Sidecar error.",
      });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleCreateDrillCase() {
    setDrillPending(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/cases/drill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: drillCategory,
          sosMode: "third_person",
          responderUnit: operator.unitCallsign,
          dispatchCenter: operator.dispatchHub,
        }),
      });
      const json = (await res.json()) as Result<SosCaseRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Drill creation failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Drill case ${json.data.case_code} created & synced to Supabase.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setDrillPending(false);
    }
  }

  async function handleAddHub(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setZoneSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/back-office/safe-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          zone_type: zoneType,
          city,
          address,
          phone,
          latitude: Number(lat),
          longitude: Number(lng),
          open_24_7: true,
          response_capacity: capacity,
        }),
      });
      const json = (await res.json()) as Result<SafeZoneRow>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Failed to create hub.",
        });
        return;
      }
      setZones((prev) => [json.data, ...prev]);
      setName("");
      setAddress("");
      setPhone("");
      setFeedback({
        type: "success",
        message: `Added dispatch hub "${json.data.name}" to Supabase.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Server error.",
      });
    } finally {
      setZoneSubmitting(false);
    }
  }

  async function handleToggle24x7(zone: SafeZoneRow) {
    try {
      const res = await fetch("/api/back-office/safe-zones", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: zone.id, open_24_7: !zone.open_24_7 }),
      });
      const json = (await res.json()) as Result<SafeZoneRow>;
      if (res.ok && json.ok) {
        setZones((prev) =>
          prev.map((z) => (z.id === zone.id ? json.data : z)),
        );
      }
    } catch {
      // Ignore transient toggle error
    }
  }

  async function handleDeleteHub(id: string) {
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/back-office/safe-zones?id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const json = (await res.json()) as Result<{ id: string }>;
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: !json.ok ? json.error : "Could not delete hub.",
        });
        return;
      }
      setZones((prev) => prev.filter((z) => z.id !== id));
      setFeedback({ type: "success", message: "Dispatch hub removed." });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Delete failed.",
      });
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-accent-primary">
              Administration &amp; AI Control
            </p>
            <h1 className="mt-1 text-h1 font-bold tracking-tight text-strong">
              {copy.backOffice.title}
            </h1>
            <p className="mt-1 max-w-2xl text-body-sm text-muted-ink">
              {copy.backOffice.subtitle}
            </p>
          </div>
          <Link
            href="/safe-zones"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-xs font-semibold text-strong hover:bg-surface-subtle"
          >
            <MapPin className="size-4 text-accent-primary" />
            View Public Hubs Map
          </Link>
        </div>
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

      {/* Top Grid: Local AI Engine & Drill Simulator */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="size-5 text-info" />
              <h2 className="text-h3 font-bold text-strong">
                Local AI Engine (Cactus Mirage + Laya)
              </h2>
            </div>
            <Badge variant={aiStatus?.online ? "success" : "danger"}>
              {aiStatus?.online ? "Sidecar Online" : "Sidecar Offline"}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-muted-ink">
            Sidecar URL:{" "}
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono">
              {aiStatus?.sidecarUrl ?? "http://127.0.0.1:8001"}
            </code>
            . Start locally with{" "}
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono">
              npm run ai:start
            </code>
            .
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-border-default bg-canvas/60 p-3">
              <p className="text-subtle-ink">Total Cases</p>
              <p className="mt-1 font-heading text-2xl font-bold text-strong">
                {totalCasesCount}
              </p>
            </div>
            <div className="rounded-xl border border-border-default bg-canvas/60 p-3">
              <p className="text-subtle-ink">Pending AI Triage</p>
              <p className="mt-1 font-heading text-2xl font-bold text-accent-primary">
                {pendingAiCount}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={handleRunBatchTriage}
              disabled={aiBusy}
              className="min-h-[44px]"
            >
              <Sparkles className="size-4" />
              {aiBusy ? "Running AI..." : "Triage Pending Cases"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={checkAiHealth}
              className="min-h-[44px]"
            >
              <RefreshCw className="size-4" />
              Re-check Health
            </Button>
          </div>
        </section>

        <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-accent-primary" />
            <h2 className="text-h3 font-bold text-strong">
              Live Drill Simulator &amp; Unit Check
            </h2>
          </div>
          <p className="mt-2 text-xs text-muted-ink">
            Active Unit: <strong>{operator.unitCallsign}</strong> · Hub:{" "}
            <strong>{operator.dispatchHub}</strong>
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <select
              aria-label="Drill category"
              value={drillCategory}
              onChange={(e) => setDrillCategory(e.target.value as SosCategory)}
              className="min-h-[44px] rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-strong"
            >
              <option value="human">Human Trauma Drill</option>
              <option value="fire">Fire Rescue Drill</option>
              <option value="animal">Animal Rescue Drill</option>
            </select>
            <Button
              type="button"
              variant="dark"
              disabled={drillPending}
              onClick={handleCreateDrillCase}
              className="min-h-[44px]"
            >
              <Plus className="size-4" />
              {drillPending ? "Creating..." : copy.dashboard.simulateDrillLabel}
            </Button>
          </div>
        </section>
      </div>

      {/* Dispatch Hubs CRUD Manager */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm lg:col-span-5">
          <h2 className="text-h3 font-bold text-strong">
            Add New Dispatch Hub
          </h2>
          <form onSubmit={handleAddHub} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="hub-name">Hub Name</Label>
              <Input
                id="hub-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Safdarjung Trauma Desk"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="hub-type">Type</Label>
                <select
                  id="hub-type"
                  value={zoneType}
                  onChange={(e) => setZoneType(e.target.value as SafeZoneType)}
                  className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-strong"
                >
                  {(Object.keys(copy.zoneTypes) as SafeZoneType[]).map((t) => (
                    <option key={t} value={t}>
                      {copy.zoneTypes[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="hub-city">City</Label>
                <Input
                  id="hub-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="hub-address">Address</Label>
              <Input
                id="hub-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="hub-phone">Phone</Label>
                <Input
                  id="hub-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91..."
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="hub-lat">Latitude</Label>
                <Input
                  id="hub-lat"
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="hub-lng">Longitude</Label>
                <Input
                  id="hub-lng"
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="hub-capacity">Response Capacity</Label>
              <Input
                id="hub-capacity"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              disabled={zoneSubmitting}
              className="min-h-[44px] w-full"
            >
              <Plus className="size-4" />
              {zoneSubmitting ? "Saving Hub..." : "Create Dispatch Hub"}
            </Button>
          </form>
        </section>

        <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-h3 font-bold text-strong">
              Managed Dispatch Hubs ({zones.length})
            </h2>
          </div>
          <div className="mt-4 max-h-[520px] divide-y divide-border-default overflow-y-auto">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-strong">{z.name}</p>
                  <p className="text-muted-ink">
                    {copy.zoneTypes[z.zone_type]} · {z.city} · {z.phone}
                  </p>
                  <p className="truncate text-subtle-ink">{z.address}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle24x7(z)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 font-semibold ${
                      z.open_24_7
                        ? "border-success-border bg-success-soft text-success"
                        : "border-border-default bg-surface-subtle text-muted-ink"
                    }`}
                  >
                    <CheckCircle2 className="size-3.5" />
                    {z.open_24_7 ? "24/7 Active" : "Limited"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${z.name}`}
                    onClick={() => handleDeleteHub(z.id)}
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-danger-border bg-danger-soft/60 text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
