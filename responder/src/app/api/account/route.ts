import { NextResponse } from "next/server";
import { clearResponderAuthCookies, requireResponderApiAuth } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function DELETE(request: Request) {
  try {
    const auth = await requireResponderApiAuth(request);
    if (!auth.ok) return auth.response;

    const supabase = createServerSupabaseClient();
    const userId = auth.session.user.id;

    await supabase.from("responder_profiles").delete().eq("id", userId);

    const { error: deleteErr } = await supabase.auth.admin.deleteUser(userId);
    if (deleteErr) {
      return NextResponse.json(
        { ok: false, error: deleteErr.message },
        { status: 500 },
      );
    }

    const res = NextResponse.json({ ok: true, data: { deletedUserId: userId } });
    clearResponderAuthCookies(res, request);
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to delete account.",
      },
      { status: 500 },
    );
  }
}
