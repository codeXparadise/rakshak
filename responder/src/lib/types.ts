export type SosMode = "self" | "third_person";
export type SosCategory = "human" | "animal" | "fire";
export type AiPriority = "critical" | "medium" | "low";
export type SosCaseStatus =
  | "reported"
  | "verified"
  | "dispatched"
  | "on_scene"
  | "resolved"
  | "cancelled";

export type TimelineStepStatus = "completed" | "active" | "pending";
export type SafeZoneType = "hospital" | "police" | "fire" | "animal_rescue";
export type MediaType = "audio" | "image" | "video";

export interface ProfileRow {
  readonly id: string;
  readonly email: string;
  readonly phone: string;
  readonly full_name: string;
  readonly date_of_birth: string | null;
  readonly gender: string | null;
  readonly city: string;
  readonly address: string;
  readonly pincode: string | null;
  readonly blood_group: string | null;
  readonly allergies: string | null;
  readonly medications: string | null;
  readonly medical_conditions: string | null;
  readonly organ_donor: boolean | null;
  readonly emergency_notes: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ResponderProfileRow {
  readonly id: string;
  readonly email: string;
  readonly full_name: string;
  readonly badge_id: string;
  readonly unit_callsign: string;
  readonly division: SosCategory | "all";
  readonly dispatch_hub: string;
  readonly phone: string | null;
  readonly role: "operator" | "supervisor" | "admin";
  readonly created_at: string;
  readonly updated_at: string;
}

export interface TrustedContactRow {
  readonly id: string;
  readonly user_id: string;
  readonly name: string;
  readonly relation: string;
  readonly phone: string;
  readonly is_primary: boolean;
  readonly notify_on_sos: boolean;
  readonly created_at: string;
}

export interface DevicePermissionRow {
  readonly id: string;
  readonly user_id: string;
  readonly permission_key: string;
  readonly label: string;
  readonly android_manifest_name: string;
  readonly granted: boolean;
  readonly updated_at: string;
}

export interface SosCaseRow {
  readonly id: string;
  readonly case_code: string;
  readonly user_id: string;
  readonly sos_mode: SosMode;
  readonly category: SosCategory;
  readonly status: SosCaseStatus;
  readonly location_address: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly accuracy_meters: number | null;
  readonly description: string | null;
  readonly quick_tags: readonly string[] | null;
  readonly responder_unit: string;
  readonly dispatch_center: string;
  readonly eta_minutes: number;
  readonly distance_km: number;
  readonly triage_summary: string;
  readonly ai_priority?: AiPriority | null;
  readonly ai_category?: SosCategory | null;
  readonly ai_confidence?: number | null;
  readonly ai_vision_summary?: string | null;
  readonly ai_reasoning?: string | null;
  readonly ai_analyzed_at?: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CaseTimelineEventRow {
  readonly id: string;
  readonly case_id: string;
  readonly step_index: number;
  readonly title: string;
  readonly subtitle: string;
  readonly status: TimelineStepStatus;
  readonly occurred_at: string | null;
  readonly created_at: string;
}

export interface CaseMediaRow {
  readonly id: string;
  readonly case_id: string;
  readonly user_id: string;
  readonly media_type: MediaType;
  readonly file_name: string;
  readonly mime_type: string;
  readonly storage_path: string;
  readonly public_url: string;
  readonly duration_seconds: number | null;
  readonly created_at: string;
}

export interface SafeZoneRow {
  readonly id: string;
  readonly name: string;
  readonly zone_type: SafeZoneType;
  readonly address: string;
  readonly city: string;
  readonly phone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly open_24_7: boolean;
  readonly response_capacity: string;
  readonly created_at: string;
}

export interface MediaBreakdown {
  readonly image: number;
  readonly video: number;
  readonly audio: number;
}

export interface EnrichedSosCase {
  readonly sosCase: SosCaseRow;
  readonly citizen: ProfileRow | null;
  readonly primaryContact: TrustedContactRow | null;
  readonly timeline: readonly CaseTimelineEventRow[];
  readonly mediaCount: number;
  readonly mediaBreakdown: MediaBreakdown;
}

export interface FullCaseBundle {
  readonly sosCase: SosCaseRow;
  readonly citizen: ProfileRow | null;
  readonly contacts: readonly TrustedContactRow[];
  readonly permissions: readonly DevicePermissionRow[];
  readonly timeline: readonly CaseTimelineEventRow[];
  readonly media: readonly CaseMediaRow[];
  readonly nearestSafeZones: readonly (SafeZoneRow & { distanceKm: number | null })[];
}

export interface ResponderOperatorSession {
  readonly operatorName: string;
  readonly unitCallsign: string;
  readonly division: SosCategory | "all";
  readonly dispatchHub: string;
  readonly badgeId: string;
  readonly checkedInAt: string;
}

export type Result<T, E = string> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: E };
