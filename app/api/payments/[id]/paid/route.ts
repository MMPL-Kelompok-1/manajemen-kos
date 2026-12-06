import { NextResponse } from "next/server";
import { markPaymentPaid } from "@/lib/services/payment";
import { requireRole } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { uploadImage } from "@/lib/storage";

// POST /api/payments/:id/paid
// Dipanggil saat penghuni menekan "Saya sudah membayar" pada tagihannya sendiri (opsional disertai bukti transfer).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole("client");
    const { id } = await params;

    let proofUrl: string | null = null;
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        proofUrl = await uploadImage(file, "proofs");
      }
    }

    const payment = await markPaymentPaid(id, session.id, proofUrl);
    return NextResponse.json({ id: payment.id, status: payment.status, proofUrl: payment.proofUrl });
  } catch (error) {
    return errorResponse(error);
  }
}
