import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "./supabase/server";
import type { ResponderProfileRow } from "./types";

export const RESPONDER_ACCESS_COOKIE = "rakshak_responder_token";
export const RESPONDER_REFRESH_COOKIE = "rakshak_responder_refresh";

const ALLOWED_RESPONDER_ROLES = new Set([
  "operator",
  "supervisor",
  "admin",
  "responder",
]);

export interface AuthenticatedResponder {
  readonly user: User;
  readonly profile: ResponderProfileRow;
  readonly accessToken: string;
}

export function isAllowedResponderRole(role: unknown): boolean {
  return typeof role === "string" && ALLOWED_RESPONDER_ROLES.has(role.toLowerCase());
}

export function isCitizenRole(role: unknown): boolean {
  return typeof role === "string" && role.toLowerCase() === "citizen";
}

function parseCookieHeader(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return "";
}

function isHttpsRequest(request?: Request): boolean {
  if (!request) return false;
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim().toLowerCase() === "https";
  return request.url.startsWith("https://");
}

export function setResponderAuthCookies(
  response: NextResponse,
  session: { access_token: string; refresh_token?: string; expires_in?: number },
  request?: Request,
): void {
  const secure = isHttpsRequest(request);
  response.cookies.set(RESPONDER_ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: session.expires_in ?? 3600,
  });
  if (session.refresh_token) {
    response.cookies.set(RESPONDER_REFRESH_COOKIE, session.refresh_token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure,
      maxAge: 60 * 60 * 24 * 7,
    });
  }
}

export function clearResponderAuthCookies(
  response: NextResponse,
  request?: Request,
): void {
  const secure = isHttpsRequest(request);
  for (const name of [RESPONDER_ACCESS_COOKIE, RESPONDER_REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure,
      maxAge: 0,
    });
  }
}

export async function verifyResponderAccount(
  user: User,
): Promise<
  | { readonly allowed: true; readonly profile: ResponderProfileRow }
  | { readonly allowed: false; readonly reason: string }
> {
  const supabase = createServerSupabaseClient();
  const appRole = user.app_metadata?.role;

  if (isCitizenRole(appRole)) {
    return {
      allowed: false,
      reason:
        "Access denied: Citizen accounts cannot sign in to the Responder/Admin Console.",
    };
  }

  const email = user.email?.trim().toLowerCase() ?? "";

  const [citizenByIdRes, citizenByEmailRes, responderRes] = await Promise.all([
    supabase.from("profiles").select("id").eq("id", user.id).maybeSingle(),
    email
      ? supabase.from("profiles").select("id").ilike("email", email).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("responder_profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (citizenByIdRes.data || citizenByEmailRes.data) {
    return {
      allowed: false,
      reason:
        "Access denied: Citizen accounts cannot sign in to the Responder/Admin Console.",
    };
  }

  const responderProfile = responderRes.data as ResponderProfileRow | null;
  if (!responderProfile) {
    return {
      allowed: false,
      reason:
        "Access denied: This account does not have an authorized Responder/Admin profile.",
    };
  }

  if (!isAllowedResponderRole(responderProfile.role)) {
    return {
      allowed: false,
      reason: "Access denied: Account role is not authorized for Responder Console.",
    };
  }

  return { allowed: true, profile: responderProfile };
}

async function readTokens(request?: Request): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  if (request) {
    const authHeader = request.headers.get("authorization") ?? "";
    const bearer = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const cookieHeader = request.headers.get("cookie");
    return {
      accessToken: bearer || parseCookieHeader(cookieHeader, RESPONDER_ACCESS_COOKIE),
      refreshToken: parseCookieHeader(cookieHeader, RESPONDER_REFRESH_COOKIE),
    };
  }

  const cookieStore = await cookies();
  return {
    accessToken: cookieStore.get(RESPONDER_ACCESS_COOKIE)?.value ?? "",
    refreshToken: cookieStore.get(RESPONDER_REFRESH_COOKIE)?.value ?? "",
  };
}

export async function resolveResponderAuth(request?: Request): Promise<
  | {
      readonly ok: true;
      readonly session: AuthenticatedResponder;
      readonly refreshed?: { access_token: string; refresh_token?: string; expires_in?: number };
    }
  | { readonly ok: false; readonly status: 401 | 403; readonly error: string }
> {
  const { accessToken, refreshToken } = await readTokens(request);
  if (!accessToken && !refreshToken) {
    return { ok: false, status: 401, error: "Responder authentication required." };
  }

  const supabase = createServerSupabaseClient();
  let activeToken = accessToken;
  let user: User | null = null;
  let refreshed:
    | { access_token: string; refresh_token?: string; expires_in?: number }
    | undefined;

  if (activeToken) {
    const { data } = await supabase.auth.getUser(activeToken);
    user = data.user ?? null;
  }

  if (!user && refreshToken) {
    const { data: refreshData, error: refreshErr } =
      await supabase.auth.refreshSession({ refresh_token: refreshToken });
    if (!refreshErr && refreshData.session && refreshData.user) {
      user = refreshData.user;
      activeToken = refreshData.session.access_token;
      refreshed = {
        access_token: refreshData.session.access_token,
        refresh_token: refreshData.session.refresh_token,
        expires_in: refreshData.session.expires_in,
      };
    }
  }

  if (!user) {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired responder session. Please sign in again.",
    };
  }

  const check = await verifyResponderAccount(user);
  if (!check.allowed) {
    return { ok: false, status: 403, error: check.reason };
  }

  return {
    ok: true,
    session: {
      user,
      profile: check.profile,
      accessToken: activeToken,
    },
    refreshed,
  };
}

export async function getAuthenticatedResponder(): Promise<AuthenticatedResponder | null> {
  const result = await resolveResponderAuth();
  return result.ok ? result.session : null;
}

export async function requireResponderSession(): Promise<AuthenticatedResponder> {
  const session = await getAuthenticatedResponder();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireResponderApiAuth(request: Request): Promise<
  | { readonly ok: true; readonly session: AuthenticatedResponder }
  | { readonly ok: false; readonly response: NextResponse }
> {
  const result = await resolveResponderAuth(request);
  if (!result.ok) {
    const res = NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status },
    );
    if (result.status === 401 || result.status === 403) {
      clearResponderAuthCookies(res, request);
    }
    return { ok: false, response: res };
  }
  return { ok: true, session: result.session };
}
