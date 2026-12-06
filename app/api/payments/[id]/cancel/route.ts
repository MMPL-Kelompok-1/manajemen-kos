import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { cancelPayment } from "@/lib/services/payment";

// POST /api/payments/:id/cancel  (khusus penghuni, tagihan sendiri)
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole("client");
    const { id } = await params;
    const payment = await cancelPayment(id, session.id);
    return NextResponse.json({ id: payment.id, status: payment.status });
  } catch (error) {
    return errorResponse(error);
  }
}
