import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/http";
import { changePassword } from "@/lib/services/auth";

// POST /api/auth/change-password  body: { currentPassword, newPassword }
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Silakan masuk terlebih dahulu" }, { status: 401 });
    }
    const body = await readJson(request);
    if (!body) return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 });
    const result = await changePassword(session.id, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
