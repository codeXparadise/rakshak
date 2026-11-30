"use client";

import { useEffect, useRef } from "react";
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { getCategoryColorHex } from "@/lib/geo";
import type { SafeZoneRow, SosCaseRow } from "@/lib/types";

interface TacticalMapProps {
  cases?: readonly SosCaseRow[];
  safeZones?: readonly SafeZoneRow[];
  focusLat?: number | null;
  focusLng?: number | null;
  zoom?: number;
  heightClassName?: string;
  onSelectCase?: (caseCode: string) => void;
}

export function TacticalMap({
  cases = [],
  safeZones = [],
  focusLat,
  focusLng,
  zoom = 11,
  heightClassName = "h-[360px]",
  onSelectCase,
}: TacticalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectCase);

  useEffect(() => {
    onSelectRef.current = onSelectCase;
  }, [onSelectCase]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const firstCaseWithCoords = cases.find(
      (c) => c.latitude !== null && c.longitude !== null,
    );
    const firstZone = safeZones[0];

    const centerLat =
      focusLat ?? firstCaseWithCoords?.latitude ?? firstZone?.latitude ?? 28.6139;
    const centerLng =
      focusLng ?? firstCaseWithCoords?.longitude ?? firstZone?.longitude ?? 77.209;

    setWorkerUrl("/maplibre-gl-worker.js");

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: {
          version: 8,
          sources: {
            osm: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [
            {
              id: "osm-tiles",
              type: "raster",
              source: "osm",
            },
          ],
        },
        center: [centerLng, centerLat],
        zoom,
      });
    } catch {
      return;
    }

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    const markers: Marker[] = [];

    for (const zone of safeZones) {
      const el = document.createElement("div");
      el.className =
        "size-3.5 rounded-full border-2 border-white bg-emerald-700 shadow-sm cursor-pointer";
      el.title = `${zone.name} (${zone.zone_type})`;

      const popup = new Popup({ offset: 12 }).setHTML(
        `<div style="font-size:12px;line-height:1.35">
          <strong>${zone.name}</strong><br/>
          <span>${zone.city} · ${zone.phone}</span><br/>
          <span style="color:#57534e">${zone.response_capacity}</span>
        </div>`,
      );

      const m = new Marker({ element: el })
        .setLngLat([zone.longitude, zone.latitude])
        .setPopup(popup)
        .addTo(map);
      markers.push(m);
    }

    for (const sos of cases) {
      if (sos.latitude === null || sos.longitude === null) continue;
      const color = getCategoryColorHex(sos.category);

      const el = document.createElement("button");
      el.type = "button";
      el.className =
        "flex size-6 items-center justify-center rounded-full border-2 border-white shadow-md cursor-pointer";
      el.style.backgroundColor = color;
      el.title = `${sos.case_code} · ${sos.location_address}`;
      el.innerHTML = `<span style="width:8px;height:8px;border-radius:9999px;background:#fff;display:block;"></span>`;

      el.addEventListener("click", () => {
        if (onSelectRef.current) {
          onSelectRef.current(sos.case_code);
        }
      });

      const popup = new Popup({ offset: 14 }).setHTML(
        `<div style="font-size:12px;line-height:1.4">
          <strong style="font-family:monospace">${sos.case_code}</strong> (${sos.status.toUpperCase()})<br/>
          <span>${sos.location_address}</span><br/>
          <span style="color:#57534e">Unit: ${sos.responder_unit} · ETA ${sos.eta_minutes}m</span>
        </div>`,
      );

      const m = new Marker({ element: el })
        .setLngLat([sos.longitude, sos.latitude])
        .setPopup(popup)
        .addTo(map);
      markers.push(m);
    }

    return () => {
      for (const m of markers) m.remove();
      map.remove();
    };
  }, [cases, safeZones, focusLat, focusLng, zoom]);

  return (
    <div
      ref={containerRef}
      aria-label="Live operational tactical map"
      className={`w-full overflow-hidden rounded-xl border border-border-default bg-surface-subtle ${heightClassName}`}
    />
  );
}
