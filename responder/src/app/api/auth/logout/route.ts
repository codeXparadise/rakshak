import { NextResponse } from "next/server";
import { clearResponderAuthCookies } from "@/lib/auth";

export async function POST(request: Request) {
  const res = NextResponse.json({ ok: true });
  clearResponderAuthCookies(res, request);
  return res;
}
