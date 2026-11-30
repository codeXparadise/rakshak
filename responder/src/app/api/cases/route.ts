import { NextResponse } from "next/server";
import { requireResponderApiAuth } from "@/lib/auth";
import { getResponderDashboardData } from "@/lib/queries";
import type { SosCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const catParam = searchParams.get("category");
    const category =
      catParam === "human" || catParam === "animal" || catParam === "fire"
        ? (catParam as SosCategory)
        : undefined;

    const data = await getResponderDashboardData(category);
    return NextResponse.json(
      { ok: true, data },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to fetch cases.",
      },
      { status: 500 },
    );
  }
}
