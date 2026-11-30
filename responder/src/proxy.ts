import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  RESPONDER_ACCESS_COOKIE,
  RESPONDER_REFRESH_COOKIE,
} from "./lib/auth";

const PUBLIC_PATHS = new Set(["/login"]);
const PUBLIC_API_PREFIXES = ["/api/auth/"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const hasAuthHeader = (request.headers.get("authorization") ?? "").startsWith("Bearer ");
  const hasToken =
    hasAuthHeader ||
    Boolean(request.cookies.get(RESPONDER_ACCESS_COOKIE)?.value) ||
    Boolean(request.cookies.get(RESPONDER_REFRESH_COOKIE)?.value);

  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  if (!hasToken) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "Responder authentication required." },
        { status: 401 },
      );
    }

    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
