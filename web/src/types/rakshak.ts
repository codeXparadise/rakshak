export type EmergencyMode = 'self' | 'third_person';
export type EmergencyCategory = 'human' | 'animal' | 'fire';
export type CaseStatus =
  | 'reported'
  | 'verified'
  | 'dispatched'
  | 'on_scene'
  | 'resolved'
  | 'cancelled';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ScreenRoute =
  | 'landing'
  | 'login'
  | 'register'
  | 'home'
  | 'self_sos'
  | 'category'
  | 'report'
  | 'submitted'
  | 'tracking';

export type HomeTab = 'sos' | 'cases' | 'circle' | 'zones' | 'med_id';

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  city: string;
  address: string;
  pincode: string;
  bloodGroup: string;
  allergies: string;
  medications: string;
  medicalConditions: string;
  organDonor: boolean;
  emergencyNotes: string;
  hapticsEnabled: boolean;
  themePreference: ThemeMode;
  createdAt: string;
}

export interface TrustedContact {
  id: string;
  userId: string;
  name: string;
  relation: string;
  phone: string;
  isPrimary: boolean;
  notifyOnSos: boolean;
  createdAt: string;
}

export interface DevicePermission {
  id?: string;
  permissionKey:
    | 'location'
    | 'camera'
    | 'microphone'
    | 'gallery_media'
    | 'contacts'
    | 'call_logs'
    | 'messages'
    | 'physical_sensors'
    | 'notifications';
  label: string;
  description: string;
  androidManifestName: string;
  granted: boolean;
  requiredForSos: boolean;
  updatedAt?: string;
}

export interface TimelineEvent {
  id: string;
  caseId: string;
  stepIndex: number;
  title: string;
  subtitle: string;
  status: 'completed' | 'active' | 'pending';
  occurredAt: string | null;
}

export interface CaseMediaItem {
  id: string;
  caseId: string;
  userId: string;
  mediaType: 'audio' | 'image' | 'video';
  fileName: string;
  mimeType: string;
  storagePath: string;
  publicUrl: string;
  durationSeconds: number;
  createdAt: string;
}

export interface SosCase {
  id: string;
  caseCode: string;
  userId: string;
  sosMode: EmergencyMode;
  category: EmergencyCategory;
  status: CaseStatus;
  locationAddress: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number;
  description: string;
  quickTags: string[];
  responderUnit: string;
  dispatchCenter: string;
  etaMinutes: number;
  distanceKm: number;
  triageSummary: string;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineEvent[];
  media: CaseMediaItem[];
}

export interface SafeZone {
  id: string;
  name: string;
  zoneType: 'hospital' | 'police' | 'fire' | 'animal_rescue';
  address: string;
  city: string;
  phone: string;
  latitude: number;
  longitude: number;
  open247: boolean;
  responseCapacity: string;
}

export interface SupabaseSyncStatus {
  configured: boolean;
  urlHost: string;
  tablesReady: boolean;
  storageReady: boolean;
  activeEngine: 'supabase_postgres' | 'supabase' | 'sqlite_local_mirror';
  realtimeEnabled: boolean;
  directPostgresHost: string;
  directPostgresConfigured: boolean;
  directPostgresConnected: boolean;
  directPostgresError?: string;
  checkedAt: string;
  missingTables: string[];
}

export interface RegistrationPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  dateOfBirth: string;
  gender: string;
  city: string;
  address: string;
  pincode: string;
  bloodGroup: string;
  allergies: string;
  medications: string;
  medicalConditions: string;
  organDonor: boolean;
  emergencyNotes: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  permissions: Record<string, boolean>;
}
