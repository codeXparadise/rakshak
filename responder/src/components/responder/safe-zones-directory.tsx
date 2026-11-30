"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
} from "lucide-react";
import { TacticalMap } from "@/components/map/tactical-map";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form-primitives";
import { copy } from "@/lib/copy";
import { readOperatorSession, saveOperatorSession } from "@/lib/responder-session";
import type { SafeZoneRow, SafeZoneType } from "@/lib/types";

interface SafeZonesDirectoryProps {
  safeZones: SafeZoneRow[];
}

export function SafeZonesDirectory({ safeZones }: SafeZonesDirectoryProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | SafeZoneType>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [selectedZone, setSelectedZone] = useState<SafeZoneRow | null>(
    safeZones[0] ?? null,
  );
  const [hubSavedName, setHubSavedName] = useState<string | null>(null);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const z of safeZones) {
      if (z.city.trim()) set.add(z.city.trim());
    }
    return Array.from(set).sort();
  }, [safeZones]);

  const filteredZones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeZones.filter((z) => {
      if (typeFilter !== "all" && z.zone_type !== typeFilter) return false;
      if (cityFilter !== "all" && z.city !== cityFilter) return false;
      if (!q) return true;
      return [z.name, z.address, z.city, z.phone, z.response_capacity]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [safeZones, typeFilter, cityFilter, search]);

  function handleSelectActiveHub(zone: SafeZoneRow) {
    const current = readOperatorSession();
    saveOperatorSession({
      ...current,
      dispatchHub: zone.name,
      checkedInAt: current.checkedInAt || new Date().toISOString(),
    });
    setHubSavedName(zone.name);
    setSelectedZone(zone);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <section className="rounded-2xl border border-border-default bg-surface p-5 shadow-layered-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-accent-primary">
              Verified Safe Zones & Hubs
            </p>
            <h1 className="mt-1 text-h1 font-bold tracking-tight text-strong">
              Regional Emergency Dispatch Directory
            </h1>
            <p className="mt-1 max-w-2xl text-body-sm text-muted-ink">
              Live hospitals, trauma centers, police PCR desks, fire tenders,
              and animal rescue hubs from the shared Supabase directory.
            </p>
          </div>
          <div className="font-mono text-xs font-semibold text-subtle-ink">
            Showing {filteredZones.length} of {safeZones.length} hubs
          </div>
        </div>
      </section>

      {hubSavedName ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success-border bg-success-soft px-4 py-3 text-body-sm font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Active operator dispatch hub switched to{" "}
          <strong>{hubSavedName}</strong>.
        </div>
      ) : null}

      {/* Filter Strip */}
      <section className="space-y-3 rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-subtle-ink" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hospital, PCR station, fire brigade, or street..."
              className="pl-10"
              aria-label="Search dispatch hubs"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-strong"
            >
              <option value="all">All Cities ({cities.length})</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by hub category"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | SafeZoneType)
              }
              className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-strong"
            >
              <option value="all">All Hub Types</option>
              {(Object.keys(copy.zoneTypes) as SafeZoneType[]).map((t) => (
                <option key={t} value={t}>
                  {copy.zoneTypes[t]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {filteredZones.map((zone) => (
            <article
              key={zone.id}
              className={`flex flex-col justify-between rounded-2xl border bg-surface p-4 shadow-layered-sm transition-all ${
                selectedZone?.id === zone.id
                  ? "border-accent-primary ring-2 ring-accent-primary/20"
                  : "border-border-default hover:border-border-strong"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline">
                    {copy.zoneTypes[zone.zone_type]}
                  </Badge>
                  <Badge variant={zone.open_24_7 ? "success" : "secondary"}>
                    {zone.open_24_7 ? "Open 24/7" : "Shift Hours"}
                  </Badge>
                </div>

                <h2 className="text-h3 font-bold text-strong">{zone.name}</h2>

                <p className="flex items-start gap-1.5 text-xs text-muted-ink">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-primary" />
                  <span>
                    {zone.address}, {zone.city}
                  </span>
                </p>

                <p className="font-mono text-[11px] font-semibold text-subtle-ink">
                  Readiness: {zone.response_capacity}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-default pt-3">
                <a
                  href={`tel:${zone.phone}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-strong px-3 font-mono text-xs font-semibold text-surface hover:bg-strong/90"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  {zone.phone}
                </a>
                <button
                  type="button"
                  onClick={() => handleSelectActiveHub(zone)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-border-strong bg-canvas px-3 text-xs font-semibold text-strong hover:bg-surface-subtle"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-accent-primary" />
                  Set Active Hub
                </button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${zone.latitude},${zone.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${zone.name} on map`}
                  className="ml-auto inline-flex min-h-[40px] items-center justify-center rounded-lg border border-border-default px-2.5 text-subtle-ink hover:bg-surface-subtle hover:text-strong"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </article>
          ))}
        </div>

        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-2xl border border-border-default bg-surface p-4 shadow-layered-sm">
            <h2 className="text-h3 font-bold text-strong">
              Safe Zone Coverage Map
            </h2>
            <p className="mb-3 text-xs text-muted-ink">
              {selectedZone
                ? `Focused: ${selectedZone.name} (${selectedZone.city})`
                : "Click any hub card to center map coordinates."}
            </p>
            <TacticalMap
              safeZones={filteredZones}
              focusLat={selectedZone?.latitude ?? null}
              focusLng={selectedZone?.longitude ?? null}
              zoom={selectedZone ? 12.5 : 4.8}
              heightClassName="h-[420px]"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
