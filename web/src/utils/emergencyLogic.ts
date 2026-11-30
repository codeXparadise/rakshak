import type {
  CaseStatus,
  DevicePermission,
  EmergencyCategory,
  EmergencyMode,
  RegistrationPayload,
  TimelineEvent,
} from '../types/rakshak';

export const OFFICIAL_LOGO_PATH = '/assets/rakshak_logo.png';

export const ANDROID_APK_DOWNLOAD_URL =
  'https://github.com/ravi-chavancodes/RAKSHAKS/releases/download/stable-prototype/rakshak.apk';

export const DEFAULT_ANDROID_PERMISSIONS: DevicePermission[] = [
  {
    permissionKey: 'location',
    label: 'Precise Location & Background GPS',
    description: 'Triangulates exact SOS coordinates and broadcasts live route updates to responders.',
    androidManifestName: 'android.permission.ACCESS_FINE_LOCATION',
    granted: false,
    requiredForSos: true,
  },
  {
    permissionKey: 'camera',
    label: 'Camera Capture',
    description: 'Captures live incident photos or video evidence for dispatch triage.',
    androidManifestName: 'android.permission.CAMERA',
    granted: false,
    requiredForSos: false,
  },
  {
    permissionKey: 'microphone',
    label: 'Microphone & Voice SOS',
    description: 'Records hands-free voice notes and ambient audio evidence during emergencies.',
    androidManifestName: 'android.permission.RECORD_AUDIO',
    granted: false,
    requiredForSos: true,
  },
  {
    permissionKey: 'gallery_media',
    label: 'Gallery Photos & Videos',
    description: 'Attaches existing photos or videos from Android media storage to an active case.',
    androidManifestName: 'android.permission.READ_MEDIA_IMAGES',
    granted: false,
    requiredForSos: false,
  },
  {
    permissionKey: 'contacts',
    label: 'Contacts Access',
    description: 'Imports family and guardians directly into your RAKSHAK Trusted Circle.',
    androidManifestName: 'android.permission.READ_CONTACTS',
    granted: false,
    requiredForSos: true,
  },
  {
    permissionKey: 'call_logs',
    label: 'Call Logs & Direct 112 Dial',
    description: 'Verifies emergency call handoffs and connects immediately with local dispatchers.',
    androidManifestName: 'android.permission.READ_CALL_LOG',
    granted: false,
    requiredForSos: false,
  },
  {
    permissionKey: 'messages',
    label: 'SMS & Offline SOS Messages',
    description: 'Sends fallback GPS coordinates via SMS to your Trusted Circle when data is weak.',
    androidManifestName: 'android.permission.SEND_SMS',
    granted: false,
    requiredForSos: true,
  },
  {
    permissionKey: 'physical_sensors',
    label: 'Physical Sensors & Fall Detection',
    description: 'Monitors accelerometer and gyroscope motion for sudden crash or fall alerts.',
    androidManifestName: 'android.permission.ACTIVITY_RECOGNITION',
    granted: false,
    requiredForSos: false,
  },
  {
    permissionKey: 'notifications',
    label: 'Urgent Dispatch Notifications',
    description: 'Keeps lock-screen responder ETA and live dispatch updates visible.',
    androidManifestName: 'android.permission.POST_NOTIFICATIONS',
    granted: false,
    requiredForSos: true,
  },
];

export const CATEGORY_META: Record<
  EmergencyCategory,
  {
    title: string;
    subtitle: string;
    icon: string;
    responderTitle: string;
    responderUnitPrefix: string;
    dispatchCenter: string;
    quickTags: string[];
  }
> = {
  human: {
    title: 'Human Emergency',
    subtitle: 'Medical, assault, or personal danger',
    icon: 'emergency',
    responderTitle: 'Ambulance Dispatched',
    responderUnitPrefix: 'Rapid Medical Unit #A',
    dispatchCenter: 'Central Dispatch Desk #4',
    quickTags: ['Unconscious', 'Heavy Bleeding', 'Severe Pain', 'Breathing Trouble'],
  },
  animal: {
    title: 'Animal & Bird Emergency',
    subtitle: 'Injured wildlife, stray, or distress',
    icon: 'cruelty_free',
    responderTitle: 'Rescue Van Dispatched',
    responderUnitPrefix: 'Wildlife Rescue Unit #W',
    dispatchCenter: 'Regional Animal Rescue Hub',
    quickTags: ['Road Injury', 'Trapped Bird', 'Severe Bleeding', 'Dehydrated / Weak'],
  },
  fire: {
    title: 'Fire & Rescue',
    subtitle: 'Fire, building hazard, or trapped rescue',
    icon: 'local_fire_department',
    responderTitle: 'Fire Tender Dispatched',
    responderUnitPrefix: 'Fire & Hydraulic Unit #F',
    dispatchCenter: 'Fire & Rescue Command #2',
    quickTags: ['Active Flames', 'Heavy Smoke', 'People Trapped', 'Gas / Electrical Leak'],
  },
};

export function generateCaseCode(seedNumber?: number): string {
  const num =
    typeof seedNumber === 'number'
      ? Math.abs(Math.floor(seedNumber)) % 90000 + 10000
      : Math.floor(10000 + Math.random() * 90000);
  return `#RK-${num}`;
}

export function validateRegistrationStep(
  step: number,
  data: Partial<RegistrationPayload>
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (!data.fullName || data.fullName.trim().length < 2) {
      errors.fullName = 'Please enter your full name (at least 2 characters).';
    }
    const email = (data.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Enter a valid email address.';
    }
    const phoneDigits = (data.phone || '').replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      errors.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (!data.password || data.password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }
  } else if (step === 2) {
    if (!data.city || data.city.trim().length < 2) {
      errors.city = 'Enter your city or district.';
    }
    if (!data.address || data.address.trim().length < 4) {
      errors.address = 'Enter your street address or landmark.';
    }
    const pin = (data.pincode || '').trim();
    if (pin && !/^[0-9A-Za-z -]{4,10}$/.test(pin)) {
      errors.pincode = 'Enter a valid postal / PIN code.';
    }
  } else if (step === 3) {
    if (!data.bloodGroup || !data.bloodGroup.trim()) {
      errors.bloodGroup = 'Select your blood group.';
    }
    if (!data.emergencyContactName || data.emergencyContactName.trim().length < 2) {
      errors.emergencyContactName = 'Add at least one primary emergency contact name.';
    }
    const contactDigits = (data.emergencyContactPhone || '').replace(/\D/g, '');
    if (contactDigits.length < 10 || contactDigits.length > 15) {
      errors.emergencyContactPhone = 'Enter a valid 10-digit emergency contact phone.';
    }
  }

  return errors;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function buildTriageSummary(params: {
  sosMode: EmergencyMode;
  category: EmergencyCategory;
  locationAddress: string;
  quickTags: string[];
  description: string;
}): string {
  const modeLabel =
    params.sosMode === 'self' ? 'Self SOS priority distress' : 'Third-person witness report';
  const catTitle = CATEGORY_META[params.category].title;
  const tagsClause =
    params.quickTags.length > 0 ? ` Indicators: ${params.quickTags.join(', ')}.` : '';
  const descClean = params.description.trim();
  const detailClause = descClean ? ` Caller notes: "${descClean.slice(0, 140)}".` : '';
  return `${modeLabel} (${catTitle}) logged at ${params.locationAddress}.${tagsClause}${detailClause} Nearest dispatch team notified with live coordinates.`;
}

export function buildInitialTimeline(params: {
  caseId: string;
  category: EmergencyCategory;
  sosMode: EmergencyMode;
  responderUnit: string;
  dispatchCenter: string;
  createdAtIso: string;
}): Omit<TimelineEvent, 'id'>[] {
  const createdTime = new Date(params.createdAtIso);
  const verifiedTime = new Date(createdTime.getTime() + 18 * 1000).toISOString();

  const onSceneSub =
    params.category === 'human'
      ? 'Paramedics & trauma kit deploy'
      : params.category === 'fire'
        ? 'Fire crew & containment deploy'
        : 'Wildlife paramedics deploy';

  const resolvedSub =
    params.category === 'human'
      ? 'Hospital handoff & medical report'
      : params.category === 'fire'
        ? 'Hazard cleared & safety audit'
        : 'Animal stabilized & shelter transfer';

  return [
    {
      caseId: params.caseId,
      stepIndex: 1,
      title: 'Incident Reported',
      subtitle: params.sosMode === 'self' ? 'Direct Self SOS Trigger' : 'Third-Person Witness Dispatch',
      status: 'completed',
      occurredAt: params.createdAtIso,
    },
    {
      caseId: params.caseId,
      stepIndex: 2,
      title: 'Verified by Dispatch',
      subtitle: params.dispatchCenter,
      status: 'completed',
      occurredAt: verifiedTime,
    },
    {
      caseId: params.caseId,
      stepIndex: 3,
      title: 'Responder En Route',
      subtitle: params.responderUnit,
      status: 'active',
      occurredAt: verifiedTime,
    },
    {
      caseId: params.caseId,
      stepIndex: 4,
      title: 'On Scene Arrival',
      subtitle: onSceneSub,
      status: 'pending',
      occurredAt: null,
    },
    {
      caseId: params.caseId,
      stepIndex: 5,
      title: 'Case Resolved',
      subtitle: resolvedSub,
      status: 'pending',
      occurredAt: null,
    },
  ];
}

export function computeNextCaseStage(currentStatus: CaseStatus): {
  nextStatus: CaseStatus;
  activeStepIndex: number;
  etaMinutes: number;
  distanceKm: number;
} {
  switch (currentStatus) {
    case 'reported':
      return { nextStatus: 'verified', activeStepIndex: 2, etaMinutes: 5, distanceKm: 1.6 };
    case 'verified':
      return { nextStatus: 'dispatched', activeStepIndex: 3, etaMinutes: 4, distanceKm: 1.2 };
    case 'dispatched':
      return { nextStatus: 'on_scene', activeStepIndex: 4, etaMinutes: 0, distanceKm: 0.0 };
    case 'on_scene':
      return { nextStatus: 'resolved', activeStepIndex: 5, etaMinutes: 0, distanceKm: 0.0 };
    default:
      return { nextStatus: currentStatus, activeStepIndex: 5, etaMinutes: 0, distanceKm: 0.0 };
  }
}

export function computePermissionReadiness(permissions: DevicePermission[]): {
  grantedCount: number;
  totalCount: number;
  requiredGranted: number;
  requiredTotal: number;
  percent: number;
} {
  const totalCount = permissions.length;
  const grantedCount = permissions.filter((p) => p.granted).length;
  const required = permissions.filter((p) => p.requiredForSos);
  const requiredGranted = required.filter((p) => p.granted).length;
  const percent = totalCount > 0 ? Math.round((grantedCount / totalCount) * 100) : 0;
  return {
    grantedCount,
    totalCount,
    requiredGranted,
    requiredTotal: required.length,
    percent,
  };
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Pending';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function phonesMatch(storedPhone: string, inputPhone: string): boolean {
  const a = normalizePhoneDigits(storedPhone);
  const b = normalizePhoneDigits(inputPhone);
  if (!a || !b) return false;
  if (a === b) return true;
  // Support matching 10-digit local numbers with country-code-prefixed numbers (e.g. +91 9876543210 vs 9876543210)
  if (a.length >= 10 && b.length >= 10) {
    return a.slice(-10) === b.slice(-10);
  }
  return false;
}

export function sanitizeUploadMimeType(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (!base) return 'application/octet-stream';
  return base;
}

