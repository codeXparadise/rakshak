import { NextResponse } from "next/server";
import { z } from "zod";
import { requireResponderApiAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const DrillSchema = z.object({
  category: z.enum(["human", "fire", "animal"]).default("human"),
  sosMode: z.enum(["self", "third_person"]).default("third_person"),
  responderUnit: z.string().trim().min(2).max(120).optional(),
  dispatchCenter: z.string().trim().min(2).max(120).optional(),
});

const DRILL_SCENARIOS = {
  human: {
    locationAddress: "MG Road Crossing near Metro Gate 2, Bengaluru",
    latitude: 12.9756,
    longitude: 77.6066,
    description:
      "[DRILL] Pedestrian struck at crosswalk. Responsive but requires trauma ambulance immobilisation.",
    quickTags: ["Road Collision", "Trauma", "Ambulance Needed"],
    triageSummary:
      "Urgent medical dispatch recommended · Road trauma at signalised crosswalk.",
    defaultUnit: "AMB-108 · Trauma Unit 02",
  },
  fire: {
    locationAddress: "Aurobindo Marg Junction near Safdarjung, New Delhi",
    latitude: 28.5685,
    longitude: 77.2072,
    description:
      "[DRILL] Electrical transformer spark and heavy smoke in commercial basement.",
    quickTags: ["Smoke Plume", "Electrical Fire", "Evacuation Active"],
    triageSummary:
      "High priority fire tender dispatch · Active smoke near commercial access.",
    defaultUnit: "FIRE-101 · Tender #04",
  },
  animal: {
    locationAddress: "Raja Garden Ring Road Flyover Service Lane, New Delhi",
    latitude: 28.6528,
    longitude: 77.1226,
    description:
      "[DRILL] Injured stray dog unable to move off service road shoulder.",
    quickTags: ["Injured Animal", "Roadside Hazard"],
    triageSummary:
      "Animal rescue ambulance requested · Safe roadside containment needed.",
    defaultUnit: "ANIM-07 · Wildlife Care Van",
  },
} as const;

export async function POST(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => ({}));
    const parsed = DrillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid drill payload." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (!profile) {
      return NextResponse.json(
        {
          ok: false,
          error: "No citizen profile exists in profiles table to attach drill case.",
        },
        { status: 400 },
      );
    }

    const scenario = DRILL_SCENARIOS[parsed.data.category];
    const now = new Date();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const caseCode = `RK-DRILL-${rand}`;

    const { data: createdCase, error: insertErr } = await supabase
      .from("sos_cases")
      .insert({
        case_code: caseCode,
        user_id: profile.id,
        sos_mode: parsed.data.sosMode,
        category: parsed.data.category,
        status: "reported",
        location_address: scenario.locationAddress,
        latitude: scenario.latitude,
        longitude: scenario.longitude,
        accuracy_meters: 4.5,
        description: scenario.description,
        quick_tags: [...scenario.quickTags],
        responder_unit: parsed.data.responderUnit ?? scenario.defaultUnit,
        dispatch_center:
          parsed.data.dispatchCenter ?? "Central Dispatch Station Desk #4",
        eta_minutes: 5,
        distance_km: 1.8,
        triage_summary: scenario.triageSummary,
      })
      .select("*")
      .single();

    if (insertErr || !createdCase) {
      return NextResponse.json(
        { ok: false, error: insertErr?.message ?? "Could not create drill case." },
        { status: 500 },
      );
    }

    const nowIso = now.toISOString();
    const timelineRows = copy.protocolSteps.map((step) => ({
      case_id: createdCase.id,
      step_index: step.stepIndex,
      title: step.title,
      subtitle: step.subtitle,
      status: step.stepIndex === 1 ? "active" : "pending",
      occurred_at: step.stepIndex === 1 ? nowIso : null,
    }));

    await supabase.from("case_timeline_events").insert(timelineRows);

    const sidecarUrl =
      process.env.AI_SIDECAR_URL?.replace(/\/$/, "") || "http://127.0.0.1:8001";
    try {
      const aiRes = await fetch(`${sidecarUrl}/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_code: createdCase.case_code,
          description: createdCase.description ?? "",
          quick_tags: createdCase.quick_tags ?? [],
          category: createdCase.category,
          sos_mode: createdCase.sos_mode,
          location_address: createdCase.location_address,
          distance_km: createdCase.distance_km,
          eta_minutes: createdCase.eta_minutes,
          accuracy_meters: createdCase.accuracy_meters,
          media: [],
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as {
          ai_priority?: string;
          ai_category?: string;
          ai_confidence?: number;
          ai_vision_summary?: string;
          ai_reasoning?: string;
        };
        await supabase
          .from("sos_cases")
          .update({
            ai_priority: aiJson.ai_priority ?? null,
            ai_category: aiJson.ai_category ?? null,
            ai_confidence: aiJson.ai_confidence ?? null,
            ai_vision_summary: aiJson.ai_vision_summary ?? null,
            ai_reasoning: aiJson.ai_reasoning ?? null,
            ai_analyzed_at: new Date().toISOString(),
          })
          .eq("id", createdCase.id);
      }
    } catch {
      // Sidecar offline or DB AI columns not migrated yet; never block SOS creation
    }

    return NextResponse.json({ ok: true, data: createdCase }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to create drill SOS.",
      },
      { status: 500 },
    );
  }
}
