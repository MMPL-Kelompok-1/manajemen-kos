import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { checkoutTenant } from "@/lib/services/tenant";

// POST /api/admin/registrations/:id/checkout  (khusus pemilik)
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole("owner");
    const { id } = await params;
    const result = await checkoutTenant(id, session.id);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
