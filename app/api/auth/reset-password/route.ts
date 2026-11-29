import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/http";
import { PASSWORD_RESET_LIMIT, assertNotLimited, clientIp, recordHit } from "@/lib/rate-limit";
import { resetPasswordWithToken } from "@/lib/services/auth";

// POST /api/auth/reset-password  body: { token, newPassword }
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 });

  const keys = [`reset-confirm:ip:${clientIp(request)}`];
  try {
    assertNotLimited(keys, PASSWORD_RESET_LIMIT);
    recordHit(keys, PASSWORD_RESET_LIMIT);
    const result = await resetPasswordWithToken(body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
