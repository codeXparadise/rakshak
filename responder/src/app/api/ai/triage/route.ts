import { NextResponse } from "next/server";
import { z } from "zod";
import { requireResponderApiAuth } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { CaseMediaRow, SosCaseRow } from "@/lib/types";

const AI_SIDECAR_URL =
  process.env.AI_SIDECAR_URL?.replace(/\/$/, "") || "http://127.0.0.1:8001";

const TriageBodySchema = z.object({
  caseCode: z.string().trim().min(1).optional(),
  runPending: z.boolean().optional(),
});

interface SidecarTriageResponse {
  ok: boolean;
  case_code: string;
  ai_priority: "critical" | "medium" | "low";
  ai_category: "human" | "fire" | "animal";
  ai_confidence: number;
  ai_vision_summary: string;
  ai_reasoning: string;
}

async function runSingleCaseTriage(
  sosCase: SosCaseRow,
  mediaRows: CaseMediaRow[],
): Promise<SidecarTriageResponse> {
  const res = await fetch(`${AI_SIDECAR_URL}/triage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      case_code: sosCase.case_code,
      description: sosCase.description ?? "",
      quick_tags: sosCase.quick_tags ?? [],
      category: sosCase.category,
      sos_mode: sosCase.sos_mode,
      location_address: sosCase.location_address,
      distance_km: sosCase.distance_km,
      eta_minutes: sosCase.eta_minutes,
      accuracy_meters: sosCase.accuracy_meters,
      media: mediaRows.map((m) => ({
        media_type: m.media_type,
        public_url: m.public_url,
        file_name: m.file_name,
        mime_type: m.mime_type,
        duration_seconds: m.duration_seconds,
      })),
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    throw new Error(`AI sidecar responded with HTTP ${res.status}`);
  }
  return (await res.json()) as SidecarTriageResponse;
}

export async function GET(request: Request) {
  const auth = await requireResponderApiAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const res = await fetch(`${AI_SIDECAR_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return NextResponse.json({
        ok: true,
        data: { online: false, sidecarUrl: AI_SIDECAR_URL },
      });
    }
    const json = (await res.json()) as Record<string, unknown>;
    return NextResponse.json({
      ok: true,
      data: { online: Boolean(json.ok), sidecarUrl: AI_SIDECAR_URL, ...json },
    });
  } catch {
    return NextResponse.json({
      ok: true,
      data: { online: false, sidecarUrl: AI_SIDECAR_URL },
    });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const raw = await request.json().catch(() => ({}));
    const parsed = TriageBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid AI triage request payload." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    let targetCases: SosCaseRow[] = [];

    if (parsed.data.caseCode) {
      const { data } = await supabase
        .from("sos_cases")
        .select("*")
        .eq("case_code", parsed.data.caseCode)
        .maybeSingle();
      if (!data) {
        return NextResponse.json(
          { ok: false, error: "SOS case not found." },
          { status: 404 },
        );
      }
      targetCases = [data as SosCaseRow];
    } else if (parsed.data.runPending) {
      const { data } = await supabase
        .from("sos_cases")
        .select("*")
        .is("ai_analyzed_at", null)
        .order("created_at", { ascending: false })
        .limit(10);
      targetCases = (data ?? []) as SosCaseRow[];
    } else {
      return NextResponse.json(
        { ok: false, error: "Provide caseCode or runPending: true." },
        { status: 400 },
      );
    }

    if (targetCases.length === 0) {
      return NextResponse.json({
        ok: true,
        data: { analyzedCount: 0, results: [] },
      });
    }

    const caseIds = targetCases.map((c) => c.id);
    const { data: allMedia } = await supabase
      .from("case_media")
      .select("*")
      .in("case_id", caseIds);

    const mediaByCase = new Map<string, CaseMediaRow[]>();
    for (const row of (allMedia ?? []) as CaseMediaRow[]) {
      const list = mediaByCase.get(row.case_id) ?? [];
      list.push(row);
      mediaByCase.set(row.case_id, list);
    }

    const results: SidecarTriageResponse[] = [];
    for (const sosCase of targetCases) {
      const result = await runSingleCaseTriage(
        sosCase,
        mediaByCase.get(sosCase.id) ?? [],
      );
      const { error: updateErr } = await supabase
        .from("sos_cases")
        .update({
          ai_priority: result.ai_priority,
          ai_category: result.ai_category,
          ai_confidence: result.ai_confidence,
          ai_vision_summary: result.ai_vision_summary,
          ai_reasoning: result.ai_reasoning,
          ai_analyzed_at: new Date().toISOString(),
        })
        .eq("id", sosCase.id);

      if (updateErr) {
        return NextResponse.json(
          {
            ok: false,
            error: `AI ran, but DB update failed (${updateErr.message}). Ensure the AI migration SQL is applied.`,
          },
          { status: 500 },
        );
      }
      results.push(result);
    }

    return NextResponse.json({
      ok: true,
      data: { analyzedCount: results.length, results },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Local AI sidecar unreachable (${err.message}). Start it with "npm run ai:start".`
            : "Local AI sidecar error.",
      },
      { status: 502 },
    );
  }
}
