import { NextResponse } from "next/server";
import { z } from "zod";
import { setResponderAuthCookies } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const RegisterSchema = z.object({
  email: z.string().trim().email("Enter a valid official email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  badgeId: z.string().trim().min(2, "Badge ID is required.").max(40),
  unitCallsign: z.string().trim().min(2, "Unit callsign is required.").max(120),
  division: z.enum(["all", "human", "animal", "fire"]).default("all"),
  dispatchHub: z.string().trim().min(2, "Dispatch hub is required.").max(160),
  inviteCode: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = RegisterSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid registration details.",
        },
        { status: 400 },
      );
    }

    const requiredInvite = process.env.RESPONDER_INVITE_CODE?.trim();
    if (requiredInvite && parsed.data.inviteCode !== requiredInvite) {
      return NextResponse.json(
        { ok: false, error: "Invalid responder authorization code." },
        { status: 403 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const supabase = createServerSupabaseClient();

    // Strictly block any email already registered as a Citizen account.
    const { data: existingCitizen } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();

    if (existingCitizen) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "This email is already registered as a Citizen account. Citizen accounts cannot register or sign in to the Responder Console.",
        },
        { status: 403 },
      );
    }

    // Also block if an auth user already exists with citizen role.
    const { data: usersList } = await supabase.auth.admin.listUsers({
      perPage: 200,
    });
    const matchedAuth = usersList?.users?.find(
      (u) => (u.email ?? "").toLowerCase() === email,
    );
    if (matchedAuth) {
      const existingRole = String(matchedAuth.app_metadata?.role ?? "").toLowerCase();
      if (existingRole === "citizen") {
        return NextResponse.json(
          {
            ok: false,
            error:
              "This email belongs to a Citizen account and cannot be used for Responder access.",
          },
          { status: 403 },
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 },
      );
    }

    const { data: createdAuth, error: createErr } =
      await supabase.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: true,
        app_metadata: { role: "operator" },
        user_metadata: {
          full_name: parsed.data.fullName,
          badge_id: parsed.data.badgeId,
        },
      });

    if (createErr || !createdAuth.user) {
      return NextResponse.json(
        { ok: false, error: createErr?.message ?? "Could not create responder user." },
        { status: 400 },
      );
    }

    const { data: profile, error: profileErr } = await supabase
      .from("responder_profiles")
      .insert({
        id: createdAuth.user.id,
        email,
        full_name: parsed.data.fullName,
        badge_id: parsed.data.badgeId,
        unit_callsign: parsed.data.unitCallsign,
        division: parsed.data.division,
        dispatch_hub: parsed.data.dispatchHub,
        role: "operator",
      })
      .select("*")
      .single();

    if (profileErr || !profile) {
      await supabase.auth.admin.deleteUser(createdAuth.user.id);
      return NextResponse.json(
        {
          ok: false,
          error: profileErr?.message ?? "Failed to create responder profile.",
        },
        { status: 403 },
      );
    }

    const { data: signedIn, error: signInErr } =
      await supabase.auth.signInWithPassword({
        email,
        password: parsed.data.password,
      });

    if (signInErr || !signedIn.session) {
      return NextResponse.json(
        {
          ok: true,
          data: { profile, session: null },
        },
        { status: 201 },
      );
    }

    const res = NextResponse.json(
      {
        ok: true,
        data: {
          profile,
          session: {
            access_token: signedIn.session.access_token,
            refresh_token: signedIn.session.refresh_token,
            expires_in: signedIn.session.expires_in,
          },
        },
      },
      { status: 201 },
    );
    setResponderAuthCookies(res, signedIn.session, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Responder signup failed.",
      },
      { status: 500 },
    );
  }
}
