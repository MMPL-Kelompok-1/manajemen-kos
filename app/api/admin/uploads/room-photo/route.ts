import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { uploadImage } from "@/lib/storage";

// POST /api/admin/uploads/room-photo  (khusus pemilik)
export async function POST(request: Request) {
  try {
    await requireRole("owner");
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File gambar wajib diunggah" }, { status: 400 });
    }
    const url = await uploadImage(file, "rooms");
    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
