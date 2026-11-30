import { NextResponse } from "next/server";
import { requireResponderApiAuth } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ caseCode: string }> },
) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const { caseCode } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Evidence file is required." },
        { status: 400 },
      );
    }

    const supabase = createServerSupabaseClient();
    const { data: sosCase } = await supabase
      .from("sos_cases")
      .select("id, user_id")
      .eq("case_code", caseCode)
      .maybeSingle();

    if (!sosCase) {
      return NextResponse.json(
        { ok: false, error: "SOS case not found." },
        { status: 404 },
      );
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `responder/${caseCode}/${Date.now()}_${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await supabase.storage
      .from("sos-media")
      .upload(storagePath, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { ok: false, error: uploadErr.message },
        { status: 500 },
      );
    }

    const { data: pub } = supabase.storage
      .from("sos-media")
      .getPublicUrl(storagePath);

    const mediaType = file.type.startsWith("audio/")
      ? "audio"
      : file.type.startsWith("video/")
        ? "video"
        : "image";

    const { data: mediaRow, error: insertErr } = await supabase
      .from("case_media")
      .insert({
        case_id: sosCase.id,
        user_id: sosCase.user_id,
        media_type: mediaType,
        file_name: safeName,
        mime_type: file.type || "application/octet-stream",
        storage_path: storagePath,
        public_url: pub.publicUrl,
        duration_seconds: 0,
      })
      .select("*")
      .single();

    if (insertErr || !mediaRow) {
      return NextResponse.json(
        { ok: false, error: insertErr?.message ?? "Failed to record media." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, data: mediaRow }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to upload evidence.",
      },
      { status: 500 },
    );
  }
}
