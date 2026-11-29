import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/health  (cek konektivitas aplikasi & database untuk uptime monitor)
export async function GET() {
  await connection();
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        status: "ok",
        database: "ok",
        latencyMs: Date.now() - startedAt,
        timestamp,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[health]", error);
    return NextResponse.json(
      {
        status: "degraded",
        database: "error",
        timestamp,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
