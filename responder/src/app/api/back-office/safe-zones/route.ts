import { NextResponse } from "next/server";
import { z } from "zod";
import { requireResponderApiAuth } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const CreateZoneSchema = z.object({
  name: z.string().trim().min(2).max(160),
  zone_type: z.enum(["hospital", "police", "fire", "animal_rescue"]),
  address: z.string().trim().min(3).max(240),
  city: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(3).max(40),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  open_24_7: z.boolean().default(true),
  response_capacity: z.string().trim().min(2).max(160),
});

const PatchZoneSchema = z.object({
  id: z.string().uuid(),
  open_24_7: z.boolean().optional(),
  response_capacity: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(3).max(40).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const raw = await request.json();
    const parsed = CreateZoneSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid hub data." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("safe_zones")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "Could not create dispatch hub." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const raw = await request.json();
    const parsed = PatchZoneSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid update payload." },
        { status: 400 },
      );
    }

    const { id, ...fields } = parsed.data;
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("safe_zones")
      .update(fields)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "Failed to update dispatch hub." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Hub id is required." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { error } = await supabase.from("safe_zones").delete().eq("id", id);

    if (error) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, data: { id } });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error." },
      { status: 500 },
    );
  }
}
