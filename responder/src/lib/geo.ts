import type { AiPriority, SosCaseRow, SosCaseStatus, SosCategory } from "./types";

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getStatusBadgeVariant(
  status: SosCaseStatus,
): "danger" | "warning" | "info" | "success" | "secondary" {
  switch (status) {
    case "reported":
      return "danger";
    case "verified":
      return "warning";
    case "dispatched":
    case "on_scene":
      return "info";
    case "resolved":
      return "success";
    case "cancelled":
      return "secondary";
  }
}

export function getEffectivePriority(sosCase: SosCaseRow): AiPriority {
  if (
    sosCase.ai_priority === "critical" ||
    sosCase.ai_priority === "medium" ||
    sosCase.ai_priority === "low"
  ) {
    return sosCase.ai_priority;
  }
  const text = `${sosCase.triage_summary} ${sosCase.description ?? ""} ${(sosCase.quick_tags ?? []).join(" ")}`.toLowerCase();
  if (
    text.includes("critical") ||
    text.includes("trauma") ||
    text.includes("unconscious") ||
    text.includes("fire") ||
    text.includes("bleeding") ||
    sosCase.status === "reported"
  ) {
    return sosCase.status === "reported" && !text.includes("minor")
      ? "critical"
      : "medium";
  }
  if (sosCase.status === "resolved" || sosCase.status === "cancelled") {
    return "low";
  }
  return "medium";
}

export function getPriorityBadgeVariant(
  priority: AiPriority,
): "danger" | "warning" | "secondary" {
  switch (priority) {
    case "critical":
      return "danger";
    case "medium":
      return "warning";
    case "low":
      return "secondary";
  }
}

export function getCategoryColorHex(category: SosCategory): string {
  switch (category) {
    case "human":
      return "#dc2626";
    case "fire":
      return "#ea580c";
    case "animal":
      return "#0d9488";
  }
}

export function buildGoogleMapsUrl(
  latitude: number | null,
  longitude: number | null,
  fallbackAddress?: string,
): string {
  if (latitude !== null && longitude !== null) {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    fallbackAddress ?? "India",
  )}`;
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  return new Date(isoString).toLocaleDateString();
}

export function formatDateTime(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
