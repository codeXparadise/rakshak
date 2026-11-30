import { describe, expect, it } from "vitest";
import {
  buildGoogleMapsUrl,
  getEffectivePriority,
  getStatusBadgeVariant,
  haversineKm,
} from "../geo";
import type { SosCaseRow } from "../types";

const BASE_CASE: SosCaseRow = {
  id: "case-1",
  case_code: "RK-TEST-001",
  user_id: "user-1",
  sos_mode: "self",
  category: "human",
  status: "reported",
  location_address: "MG Road, Bengaluru",
  latitude: 12.9756,
  longitude: 77.6066,
  accuracy_meters: 5,
  description: "Road accident",
  quick_tags: ["Trauma"],
  responder_unit: "AMB-108",
  dispatch_center: "Central Hub",
  eta_minutes: 5,
  distance_km: 1.8,
  triage_summary: "Urgent trauma response needed",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe("geo & priority helpers", () => {
  it("prefers persisted ai_priority when available", () => {
    expect(
      getEffectivePriority({ ...BASE_CASE, ai_priority: "low" }),
    ).toBe("low");
    expect(
      getEffectivePriority({ ...BASE_CASE, ai_priority: "critical" }),
    ).toBe("critical");
  });

  it("derives fallback priority when ai_priority is not yet set", () => {
    expect(getEffectivePriority(BASE_CASE)).toBe("critical");
    expect(
      getEffectivePriority({
        ...BASE_CASE,
        status: "resolved",
        triage_summary: "Minor checkup complete",
        description: "Minor checkup",
        quick_tags: [],
      }),
    ).toBe("low");
  });

  it("builds Google Maps coordinates URL when lat/lng exist", () => {
    expect(buildGoogleMapsUrl(28.6139, 77.209)).toBe(
      "https://www.google.com/maps?q=28.6139,77.209",
    );
    expect(buildGoogleMapsUrl(null, null, "Connaught Place")).toContain(
      "Connaught%20Place",
    );
  });

  it("computes realistic haversine distance", () => {
    const km = haversineKm(28.6139, 77.209, 28.5685, 77.2072);
    expect(km).toBeGreaterThan(4.5);
    expect(km).toBeLessThan(5.5);
  });

  it("maps case statuses to semantic badge variants", () => {
    expect(getStatusBadgeVariant("reported")).toBe("danger");
    expect(getStatusBadgeVariant("dispatched")).toBe("info");
    expect(getStatusBadgeVariant("resolved")).toBe("success");
  });
});
