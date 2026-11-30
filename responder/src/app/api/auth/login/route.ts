import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearResponderAuthCookies,
  setResponderAuthCookies,
  verifyResponderAccount,
} from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const LoginSchema = z.object({
  email: z.string().trim().email("Enter a valid official email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = LoginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid login credentials.",
        },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });

    if (error || !data.user || !data.session) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "Invalid email or password." },
        { status: 401 },
      );
    }

    const eligibility = await verifyResponderAccount(data.user);
    if (!eligibility.allowed) {
      const denied = NextResponse.json(
        { ok: false, error: eligibility.reason },
        { status: 403 },
      );
      clearResponderAuthCookies(denied, request);
      return denied;
    }

    const res = NextResponse.json({
      ok: true,
      data: {
        profile: eligibility.profile,
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_in: data.session.expires_in,
        },
      },
    });
    setResponderAuthCookies(res, data.session, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Authentication failed.",
      },
      { status: 500 },
    );
  }
}
