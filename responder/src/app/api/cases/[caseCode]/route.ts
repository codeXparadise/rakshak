import { NextResponse } from "next/server";
import { requireResponderApiAuth } from "@/lib/auth";
import { getCaseBundleByCode } from "@/lib/queries";

export async function GET(
  request: Request,
  context: { params: Promise<{ caseCode: string }> },
) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const { caseCode } = await context.params;
    const bundle = await getCaseBundleByCode(caseCode);
    if (!bundle) {
      return NextResponse.json(
        { ok: false, error: "SOS case not found." },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true, data: bundle });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to load case.",
      },
      { status: 500 },
    );
  }
}
