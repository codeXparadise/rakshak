import type { ResponderOperatorSession } from "./types";

const STORAGE_KEY = "rakshak_responder_operator_v1";

export const DEFAULT_OPERATOR_SESSION: ResponderOperatorSession = {
  operatorName: "Inspector Vikram Singh",
  unitCallsign: "PCR-PCR4 · Rapid Response Unit",
  division: "all",
  dispatchHub: "AIIMS Trauma & Emergency Center",
  badgeId: "OPS-108",
  checkedInAt: "",
};

let cachedRaw: string | null = null;
let cachedSnapshot: ResponderOperatorSession = DEFAULT_OPERATOR_SESSION;

export function readOperatorSession(): ResponderOperatorSession {
  if (typeof window === "undefined") {
    return DEFAULT_OPERATOR_SESSION;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedRaw = null;
      cachedSnapshot = DEFAULT_OPERATOR_SESSION;
      return cachedSnapshot;
    }
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<ResponderOperatorSession>;
    cachedRaw = raw;
    cachedSnapshot = {
      operatorName:
        parsed.operatorName?.trim() || DEFAULT_OPERATOR_SESSION.operatorName,
      unitCallsign:
        parsed.unitCallsign?.trim() || DEFAULT_OPERATOR_SESSION.unitCallsign,
      division: parsed.division ?? DEFAULT_OPERATOR_SESSION.division,
      dispatchHub:
        parsed.dispatchHub?.trim() || DEFAULT_OPERATOR_SESSION.dispatchHub,
      badgeId: parsed.badgeId?.trim() || DEFAULT_OPERATOR_SESSION.badgeId,
      checkedInAt: parsed.checkedInAt || "",
    };
    return cachedSnapshot;
  } catch {
    return DEFAULT_OPERATOR_SESSION;
  }
}

export function saveOperatorSession(session: ResponderOperatorSession): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(session);
    cachedRaw = serialized;
    cachedSnapshot = session;
    window.localStorage.setItem(STORAGE_KEY, serialized);
    window.dispatchEvent(new Event("rakshak-operator-change"));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function clearOperatorSession(): void {
  if (typeof window === "undefined") return;
  try {
    cachedRaw = null;
    cachedSnapshot = DEFAULT_OPERATOR_SESSION;
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("rakshak-operator-change"));
  } catch {
    // Ignore storage errors
  }
}
