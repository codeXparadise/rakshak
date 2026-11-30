import { NextResponse } from "next/server";
import { z } from "zod";
import { requireResponderApiAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { SosCaseStatus, TimelineStepStatus } from "@/lib/types";

const TransitionBodySchema = z.object({
  targetStatus: z.enum([
    "reported",
    "verified",
    "dispatched",
    "on_scene",
    "resolved",
    "cancelled",
  ]),
  responderUnit: z.string().trim().min(2).max(120).optional(),
  dispatchCenter: z.string().trim().min(2).max(120).optional(),
  etaMinutes: z.number().int().min(0).max(180).optional(),
  note: z.string().trim().max(300).optional(),
});

function buildTimelineUpdates(
  caseId: string,
  targetStatus: SosCaseStatus,
  nowIso: string,
  note?: string,
) {
  const activeStepMap: Record<SosCaseStatus, number> = {
    reported: 1,
    verified: 2,
    dispatched: 3,
    on_scene: 4,
    resolved: 6, // all 1..5 completed
    cancelled: 0,
  };

  const targetStep = activeStepMap[targetStatus];

  return copy.protocolSteps.map((step) => {
    let stepStatus: TimelineStepStatus = "pending";
    let subtitle: string = step.subtitle;
    let occurredAt: string | null = null;

    if (targetStatus === "resolved") {
      stepStatus = "completed";
      occurredAt = nowIso;
    } else if (targetStatus === "cancelled") {
      if (step.stepIndex === 1) {
        stepStatus = "completed";
        occurredAt = nowIso;
      } else if (step.stepIndex === 2) {
        stepStatus = "active";
        subtitle = note
          ? `Case cancelled by responder: ${note}`
          : "Case cancelled during field triage.";
        occurredAt = nowIso;
      }
    } else if (step.stepIndex < targetStep) {
      stepStatus = "completed";
      occurredAt = nowIso;
    } else if (step.stepIndex === targetStep) {
      stepStatus = "active";
      occurredAt = nowIso;
      if (note) {
        subtitle = `${step.subtitle} Note: ${note}`;
      }
    }

    return {
      case_id: caseId,
      step_index: step.stepIndex,
      title: step.title,
      subtitle,
      status: stepStatus,
      occurred_at: occurredAt,
    };
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ caseCode: string }> },
) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const { caseCode } = await context.params;
    const raw = await request.json();
    const parsed = TransitionBodySchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid transition payload." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("sos_cases")
      .select("*")
      .eq("case_code", caseCode)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { ok: false, error: "SOS case not found." },
        { status: 404 },
      );
    }

    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = {
      status: parsed.data.targetStatus,
      updated_at: nowIso,
    };

    if (parsed.data.responderUnit) {
      updates.responder_unit = parsed.data.responderUnit;
    }
    if (parsed.data.dispatchCenter) {
      updates.dispatch_center = parsed.data.dispatchCenter;
    }
    if (typeof parsed.data.etaMinutes === "number") {
      updates.eta_minutes = parsed.data.etaMinutes;
    } else if (
      parsed.data.targetStatus === "on_scene" ||
      parsed.data.targetStatus === "resolved"
    ) {
      updates.eta_minutes = 0;
    }

    const { data: updatedCase, error: updateErr } = await supabase
      .from("sos_cases")
      .update(updates)
      .eq("id", existing.id)
      .select("*")
      .single();

    if (updateErr || !updatedCase) {
      return NextResponse.json(
        { ok: false, error: updateErr?.message ?? "Failed to update case status." },
        { status: 500 },
      );
    }

    const timelineRows = buildTimelineUpdates(
      existing.id,
      parsed.data.targetStatus,
      nowIso,
      parsed.data.note,
    );

    const { error: timelineErr } = await supabase
      .from("case_timeline_events")
      .upsert(timelineRows, { onConflict: "case_id,step_index" });

    if (timelineErr) {
      return NextResponse.json(
        { ok: false, error: timelineErr.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, data: updatedCase });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unexpected transition error.",
      },
      { status: 500 },
    );
  }
}
