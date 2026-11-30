import { NextResponse } from "next/server";
import { resolveResponderAuth, setResponderAuthCookies } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await resolveResponderAuth(request);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  const res = NextResponse.json({
    ok: true,
    data: {
      user: { id: auth.session.user.id, email: auth.session.user.email },
      profile: auth.session.profile,
    },
  });

  if (auth.refreshed) {
    setResponderAuthCookies(res, auth.refreshed, request);
  }

  return res;
}
