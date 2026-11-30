import type { AiPriority, SafeZoneType, SosCaseStatus, SosCategory } from "./types";

export const copy = {
  brand: {
    name: "RAKSHAK",
    portalName: "Responder Command",
    tagline: "Live Emergency Dispatch & Local AI Triage Console",
    disclaimer:
      "RAKSHAK Responder Console coordinates verified local response teams alongside official services (112, 108, 101). AI triage is advisory only.",
  },
  emergencyNumbers: [
    { code: "112", label: "National Emergency", href: "tel:112" },
    { code: "108", label: "Ambulance", href: "tel:108" },
    { code: "101", label: "Fire", href: "tel:101" },
  ] as const,
  nav: {
    overview: "Overview",
    cases: "Cases",
    human: "Human",
    animal: "Animal",
    fire: "Fire & Events",
    backOffice: "Back-Office",
    safeZones: "Dispatch Hubs",
    profile: "Profile",
    login: "Sign In",
    switchUnit: "Switch Unit",
    helplineLabel: "Direct Helplines",
  },
  statuses: {
    reported: "Reported (New)",
    verified: "Verified",
    dispatched: "Dispatched",
    on_scene: "On Scene",
    resolved: "Resolved",
    cancelled: "Cancelled",
  } satisfies Record<SosCaseStatus, string>,
  priorities: {
    critical: "Critical",
    medium: "Medium",
    low: "Low",
  } satisfies Record<AiPriority, string>,
  categories: {
    human: "Human Medical / Trauma",
    fire: "Fire & Rescue",
    animal: "Animal / Wildlife",
  } satisfies Record<SosCategory, string>,
  categoryShort: {
    human: "Human SOS",
    fire: "Fire & Events",
    animal: "Animal Rescue",
  } satisfies Record<SosCategory, string>,
  zoneTypes: {
    hospital: "Hospital & Trauma",
    police: "Police / PCR",
    fire: "Fire & Hydraulic",
    animal_rescue: "Animal Rescue",
  } satisfies Record<SafeZoneType, string>,
  protocolSteps: [
    {
      stepIndex: 1,
      title: "SOS Alert Logged",
      subtitle: "Citizen emergency trigger recorded with location & triage tags.",
    },
    {
      stepIndex: 2,
      title: "Dispatch Verified",
      subtitle: "Operator validated severity, coordinates, and responder suitability.",
    },
    {
      stepIndex: 3,
      title: "Unit Dispatched",
      subtitle: "Field responder unit assigned and en route with live ETA tracking.",
    },
    {
      stepIndex: 4,
      title: "Arrived On Scene",
      subtitle: "Response team reached incident coordinates and initiated assistance.",
    },
    {
      stepIndex: 5,
      title: "Case Resolved",
      subtitle: "Incident stabilized, medical/safety handoff completed, and file closed.",
    },
  ] as const,
  login: {
    title: "Responder Sign-In & Shift Access",
    subtitle:
      "Sign in with your Supabase responder account to sync profile, change password, or check in your active dispatch unit.",
    submitLabel: "Sign In to Console",
    defaultBadge: "OPS-204",
  },
  dashboard: {
    title: "Command Overview",
    subtitle:
      "Single-glance emergency insights, live local AI triage (Cactus Mirage + Laya), and real-time division routing.",
    emptyTitle: "No active SOS alerts in the queue",
    emptyDescription:
      "Your console is live-subscribed to sos_cases. New emergency reports submitted by citizens appear here automatically.",
    simulateDrillLabel: "Create Drill SOS",
    aiAdvisoryNotice:
      "AI-Suggested priority & division are generated locally by Cactus Mirage + Laya as decision support only — always confirm clinically/operationally.",
  },
  notifications: {
    title: "Live Alerts",
    empty: "No unread SOS notifications.",
    markAllRead: "Mark all read",
  },
  backOffice: {
    title: "Back-Office Operations",
    subtitle:
      "Manage dispatch hubs, monitor local AI models (Cactus Mirage + Laya), run batch triage, and simulate field drills.",
  },
  profile: {
    title: "Responder Account & Profile",
    subtitle:
      "Update your operator profile, change password, manage shift callsign, or delete your account.",
  },
  tableHeaders: {
    caseInfo: "Case & SOS Mode",
    division: "Division",
    status: "Status",
    impact: "AI-Suggested Impact",
    location: "Live Location",
    dateTime: "Date & Time",
    contact: "Trusted Circle & Citizen",
    evidence: "Evidence",
    action: "Action",
  },
} as const;
