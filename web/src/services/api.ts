import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CaseMediaItem,
  DevicePermission,
  EmergencyCategory,
  EmergencyMode,
  RegistrationPayload,
  SafeZone,
  SosCase,
  SupabaseSyncStatus,
  ThemeMode,
  TrustedContact,
  UserProfile,
} from '../types/rakshak';

// Session token stored strictly in JS memory (never persisted to localStorage/sessionStorage)
let inMemoryToken: string | null = null;
let supabaseClient: SupabaseClient | null = null;

export function setSessionToken(token: string | null): void {
  inMemoryToken = token;
}

export function getSessionToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchPublicConfig(): Promise<{
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncStatus: SupabaseSyncStatus;
}> {
  const cfg = await apiFetch<{
    supabaseUrl: string;
    supabaseAnonKey: string;
    syncStatus: SupabaseSyncStatus;
  }>('/api/config/public');

  if (cfg.supabaseUrl && cfg.supabaseAnonKey && !supabaseClient) {
    supabaseClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cfg;
}

export async function verifySupabaseSync(): Promise<{ syncStatus: SupabaseSyncStatus }> {
  return apiFetch('/api/system/verify-supabase', { method: 'POST' });
}

export async function migrateDirectPostgresApi(): Promise<{
  migrated: boolean;
  message: string;
  syncStatus: SupabaseSyncStatus;
}> {
  return apiFetch('/api/system/migrate-postgres', { method: 'POST' });
}

export async function fetchSchemaSql(): Promise<{ sql: string }> {
  return apiFetch('/api/system/schema-sql');
}

export interface AuthSessionResponse {
  token: string;
  profile: UserProfile;
  contacts: TrustedContact[];
  permissions: DevicePermission[];
  cases: SosCase[];
  syncStatus: SupabaseSyncStatus;
}

export async function registerUserApi(payload: RegistrationPayload): Promise<AuthSessionResponse> {
  const data = await apiFetch<AuthSessionResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(data.token);
  return data;
}

export async function loginUserApi(
  identifier: string,
  password: string
): Promise<AuthSessionResponse> {
  const data = await apiFetch<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  setSessionToken(data.token);
  return data;
}

export async function fetchCurrentSessionApi(): Promise<Omit<AuthSessionResponse, 'token'>> {
  return apiFetch('/api/auth/me');
}

export async function updateProfileApi(
  patch: Partial<{
    email: string;
    fullName: string;
    phone: string;
    city: string;
    address: string;
    pincode: string;
    dateOfBirth: string;
    gender: string;
    bloodGroup: string;
    allergies: string;
    medications: string;
    medicalConditions: string;
    organDonor: boolean;
    emergencyNotes: string;
    hapticsEnabled: boolean;
    themePreference: ThemeMode;
  }>
): Promise<{ profile: UserProfile }> {
  return apiFetch('/api/profile', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function deleteAccountApi(): Promise<{ ok: boolean }> {
  return apiFetch('/api/account', {
    method: 'DELETE',
  });
}

export async function addTrustedContactApi(input: {
  name: string;
  relation: string;
  phone: string;
  isPrimary?: boolean;
}): Promise<{ contact: TrustedContact; contacts: TrustedContact[] }> {
  return apiFetch('/api/contacts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteTrustedContactApi(
  id: string
): Promise<{ deleted: boolean; contacts: TrustedContact[] }> {
  return apiFetch(`/api/contacts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updatePermissionApi(
  permissionKey: DevicePermission['permissionKey'],
  granted: boolean
): Promise<{ permissions: DevicePermission[] }> {
  return apiFetch('/api/permissions', {
    method: 'PUT',
    body: JSON.stringify({ permissionKey, granted }),
  });
}

export async function fetchSafeZonesApi(zoneType?: string): Promise<{ zones: SafeZone[] }> {
  const qs = zoneType && zoneType !== 'all' ? `?zoneType=${encodeURIComponent(zoneType)}` : '';
  return apiFetch(`/api/safe-zones${qs}`);
}

export async function createSosCaseApi(input: {
  sosMode: EmergencyMode;
  category: EmergencyCategory;
  locationAddress: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number;
  description?: string;
  quickTags?: string[];
}): Promise<{ sosCase: SosCase }> {
  return apiFetch('/api/cases', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchCaseByIdApi(caseId: string): Promise<{ sosCase: SosCase }> {
  return apiFetch(`/api/cases/${encodeURIComponent(caseId)}`);
}

export async function advanceCaseStageApi(caseId: string): Promise<{ sosCase: SosCase }> {
  return apiFetch(`/api/cases/${encodeURIComponent(caseId)}/advance`, {
    method: 'POST',
  });
}

export async function uploadCaseMediaApi(
  caseId: string,
  file: Blob,
  fileName: string,
  durationSeconds = 0
): Promise<{ media: CaseMediaItem; sosCase: SosCase | null }> {
  const form = new FormData();
  form.append('file', file, fileName);
  form.append('durationSeconds', String(durationSeconds));
  return apiFetch(`/api/cases/${encodeURIComponent(caseId)}/media`, {
    method: 'POST',
    body: form,
  });
}

export function subscribeToCaseRealtime(
  caseId: string,
  realtimeTablesReady: boolean,
  onCaseUpdated: (sosCase: SosCase) => void
): () => void {
  const cleanups: Array<() => void> = [];

  // 1. Live SSE stream backed by server database
  if (inMemoryToken && typeof EventSource !== 'undefined') {
    const es = new EventSource(
      `/api/cases/${encodeURIComponent(caseId)}/stream?token=${encodeURIComponent(inMemoryToken)}`
    );
    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as SosCase;
        onCaseUpdated(parsed);
      } catch {
        // Ignore heartbeat frames
      }
    };
    cleanups.push(() => es.close());
  }

  // 2. Direct Supabase Realtime postgres_changes subscription when schema tables are live
  if (supabaseClient && realtimeTablesReady) {
    const channel = supabaseClient
      .channel(`rakshak-case-${caseId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sos_cases', filter: `id=eq.${caseId}` },
        () => {
          fetchCaseByIdApi(caseId)
            .then((res) => onCaseUpdated(res.sosCase))
            .catch(() => {});
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'case_timeline_events', filter: `case_id=eq.${caseId}` },
        () => {
          fetchCaseByIdApi(caseId)
            .then((res) => onCaseUpdated(res.sosCase))
            .catch(() => {});
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'case_media', filter: `case_id=eq.${caseId}` },
        () => {
          fetchCaseByIdApi(caseId)
            .then((res) => onCaseUpdated(res.sosCase))
            .catch(() => {});
        }
      )
      .subscribe();

    cleanups.push(() => {
      supabaseClient?.removeChannel(channel);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
