import { haversineKm } from "./geo";
import {
  createServerSupabaseClient,
  hasValidServiceRoleKey,
} from "./supabase/server";
import type {
  CaseMediaRow,
  CaseTimelineEventRow,
  DevicePermissionRow,
  EnrichedSosCase,
  FullCaseBundle,
  MediaBreakdown,
  ProfileRow,
  SafeZoneRow,
  SosCaseRow,
  SosCategory,
  TrustedContactRow,
} from "./types";

export async function getResponderDashboardData(
  categoryFilter?: SosCategory,
): Promise<{
  cases: EnrichedSosCase[];
  safeZones: SafeZoneRow[];
  dataWarning?: string;
}> {
  const supabase = createServerSupabaseClient();
  const serviceKeyOk = hasValidServiceRoleKey();

  let casesQuery = supabase
    .from("sos_cases")
    .select("*")
    .order("created_at", { ascending: false });

  if (categoryFilter) {
    casesQuery = casesQuery.eq("category", categoryFilter);
  }

  const [casesRes, zonesRes, profilesRes, contactsRes, timelineRes, mediaRes] =
    await Promise.all([
      casesQuery,
      supabase
        .from("safe_zones")
        .select("*")
        .order("city", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("profiles")
        .select(
          "id, email, phone, full_name, date_of_birth, gender, city, address, pincode, blood_group, allergies, medications, medical_conditions, organ_donor, emergency_notes, created_at, updated_at",
        ),
      supabase
        .from("trusted_contacts")
        .select("*")
        .order("is_primary", { ascending: false }),
      supabase
        .from("case_timeline_events")
        .select("*")
        .order("step_index", { ascending: true }),
      supabase.from("case_media").select("id, case_id, media_type"),
    ]);

  const rawCases = (casesRes.data ?? []) as SosCaseRow[];
  const safeZones = (zonesRes.data ?? []) as SafeZoneRow[];
  const profiles = (profilesRes.data ?? []) as ProfileRow[];
  const contacts = (contactsRes.data ?? []) as TrustedContactRow[];
  const events = (timelineRes.data ?? []) as CaseTimelineEventRow[];
  const mediaRows = (mediaRes.data ?? []) as {
    id: string;
    case_id: string;
    media_type: "audio" | "image" | "video";
  }[];

  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const primaryContactMap = new Map<string, TrustedContactRow>();
  for (const contact of contacts) {
    if (!primaryContactMap.has(contact.user_id)) {
      primaryContactMap.set(contact.user_id, contact);
    }
  }

  const timelineMap = new Map<string, CaseTimelineEventRow[]>();
  for (const ev of events) {
    const arr = timelineMap.get(ev.case_id) ?? [];
    arr.push(ev);
    timelineMap.set(ev.case_id, arr);
  }

  const mediaBreakdownMap = new Map<
    string,
    { total: number; image: number; video: number; audio: number }
  >();
  for (const m of mediaRows) {
    const entry = mediaBreakdownMap.get(m.case_id) ?? {
      total: 0,
      image: 0,
      video: 0,
      audio: 0,
    };
    entry.total += 1;
    if (m.media_type === "image") entry.image += 1;
    else if (m.media_type === "video") entry.video += 1;
    else if (m.media_type === "audio") entry.audio += 1;
    mediaBreakdownMap.set(m.case_id, entry);
  }

  const cases: EnrichedSosCase[] = rawCases.map((sosCase) => {
    const mediaStats = mediaBreakdownMap.get(sosCase.id) ?? {
      total: 0,
      image: 0,
      video: 0,
      audio: 0,
    };
    const mediaBreakdown: MediaBreakdown = {
      image: mediaStats.image,
      video: mediaStats.video,
      audio: mediaStats.audio,
    };
    return {
      sosCase,
      citizen: profileMap.get(sosCase.user_id) ?? null,
      primaryContact: primaryContactMap.get(sosCase.user_id) ?? null,
      timeline: timelineMap.get(sosCase.id) ?? [],
      mediaCount: mediaStats.total,
      mediaBreakdown,
    };
  });

  let dataWarning: string | undefined;
  if (casesRes.error) {
    dataWarning = `Supabase query error: ${casesRes.error.message}`;
  } else if (!serviceKeyOk && rawCases.length === 0) {
    dataWarning =
      "SUPABASE_SERVICE_ROLE_KEY in rakshak-responder/.env is not a valid Supabase service_role key (must start with eyJ... or sb_secret_...), so server queries are running with the anon key and RLS may hide sos_cases.";
  }

  return { cases, safeZones, dataWarning };
}

export async function getCaseBundleByCode(
  caseCode: string,
): Promise<FullCaseBundle | null> {
  const supabase = createServerSupabaseClient();

  const { data: sosCase } = await supabase
    .from("sos_cases")
    .select("*")
    .eq("case_code", caseCode)
    .maybeSingle();

  if (!sosCase) {
    return null;
  }

  const typedCase = sosCase as SosCaseRow;

  const [profileRes, contactsRes, permsRes, timelineRes, mediaRes, zonesRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, email, phone, full_name, date_of_birth, gender, city, address, pincode, blood_group, allergies, medications, medical_conditions, organ_donor, emergency_notes, created_at, updated_at",
        )
        .eq("id", typedCase.user_id)
        .maybeSingle(),
      supabase
        .from("trusted_contacts")
        .select("*")
        .eq("user_id", typedCase.user_id)
        .order("is_primary", { ascending: false }),
      supabase
        .from("device_permissions")
        .select("*")
        .eq("user_id", typedCase.user_id)
        .order("permission_key", { ascending: true }),
      supabase
        .from("case_timeline_events")
        .select("*")
        .eq("case_id", typedCase.id)
        .order("step_index", { ascending: true }),
      supabase
        .from("case_media")
        .select("*")
        .eq("case_id", typedCase.id)
        .order("created_at", { ascending: false }),
      supabase.from("safe_zones").select("*"),
    ]);

  const zones = ((zonesRes.data ?? []) as SafeZoneRow[]).map((zone) => ({
    ...zone,
    distanceKm:
      typedCase.latitude !== null && typedCase.longitude !== null
        ? Number(
            haversineKm(
              typedCase.latitude,
              typedCase.longitude,
              zone.latitude,
              zone.longitude,
            ).toFixed(2),
          )
        : null,
  }));

  zones.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

  return {
    sosCase: typedCase,
    citizen: (profileRes.data as ProfileRow | null) ?? null,
    contacts: (contactsRes.data ?? []) as TrustedContactRow[],
    permissions: (permsRes.data ?? []) as DevicePermissionRow[],
    timeline: (timelineRes.data ?? []) as CaseTimelineEventRow[],
    media: (mediaRes.data ?? []) as CaseMediaRow[],
    nearestSafeZones: zones.slice(0, 6),
  };
}

export async function getSafeZonesDirectory(): Promise<SafeZoneRow[]> {
  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from("safe_zones")
    .select("*")
    .order("city", { ascending: true })
    .order("zone_type", { ascending: true })
    .order("name", { ascending: true });

  return (data ?? []) as SafeZoneRow[];
}
