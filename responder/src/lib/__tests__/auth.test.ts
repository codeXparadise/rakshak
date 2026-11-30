import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isAllowedResponderRole, isCitizenRole } from "../auth";
import { proxy } from "../../proxy";

describe("responder RBAC and route protection", () => {
  it("recognizes valid responder/admin roles and rejects citizen roles", () => {
    expect(isAllowedResponderRole("operator")).toBe(true);
    expect(isAllowedResponderRole("supervisor")).toBe(true);
    expect(isAllowedResponderRole("admin")).toBe(true);
    expect(isAllowedResponderRole("responder")).toBe(true);
    expect(isAllowedResponderRole("citizen")).toBe(false);
    expect(isAllowedResponderRole("")).toBe(false);
    expect(isAllowedResponderRole(undefined)).toBe(false);

    expect(isCitizenRole("citizen")).toBe(true);
    expect(isCitizenRole("CITIZEN")).toBe(true);
    expect(isCitizenRole("admin")).toBe(false);
  });

  it("redirects unauthenticated page requests to /login via proxy", () => {
    for (const pathname of ["/", "/cases", "/human", "/fire", "/animal", "/back-office", "/profile", "/safe-zones"]) {
      const req = new NextRequest(`http://127.0.0.1:3001${pathname}`);
      const res = proxy(req);
      expect(res.status).toBe(307);
      const location = res.headers.get("location") ?? "";
      expect(location).toContain("/login");
    }
  });

  it("returns 401 JSON for unauthenticated protected API requests", () => {
    for (const pathname of ["/api/cases", "/api/cases/drill", "/api/back-office/safe-zones", "/api/ai/triage", "/api/account"]) {
      const req = new NextRequest(`http://127.0.0.1:3001${pathname}`);
      const res = proxy(req);
      expect(res.status).toBe(401);
    }
  });

  it("allows public /login and /api/auth/* routes through proxy", () => {
    for (const pathname of ["/login", "/api/auth/login", "/api/auth/register", "/api/auth/logout"]) {
      const req = new NextRequest(`http://127.0.0.1:3001${pathname}`);
      const res = proxy(req);
      expect(res.status).toBe(200);
    }
  });
});
