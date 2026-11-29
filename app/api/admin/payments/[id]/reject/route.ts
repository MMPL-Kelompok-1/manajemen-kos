import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { rejectPayment } from "@/lib/services/payment";

// POST /api/admin/payments/:id/reject  (khusus admin)
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole("owner");
    const { id } = await params;
    const payment = await rejectPayment(id, session.id);
    return NextResponse.json({ id: payment.id, status: payment.status });
  } catch (error) {
    return errorResponse(error);
  }
}
