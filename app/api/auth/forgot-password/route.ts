import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/http";
import { PASSWORD_RESET_LIMIT, assertNotLimited, clientIp, recordHit } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/services/auth";

// POST /api/auth/forgot-password  body: { email }
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const keys = [`reset:ip:${clientIp(request)}`];
  if (email) keys.push(`reset:email:${email}`);

  try {
    assertNotLimited(keys, PASSWORD_RESET_LIMIT);
    recordHit(keys, PASSWORD_RESET_LIMIT);
    const result = await requestPasswordReset(body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
