import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/http";
import { deleteRoom, updateRoom } from "@/lib/services/room";

// PATCH /api/admin/rooms/:id  (khusus pemilik)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole("owner");
    const { id } = await params;
    const body = await readJson(request);
    if (!body) return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 });
    const room = await updateRoom(id, body);
    return NextResponse.json({ id: room.id });
  } catch (error) {
    return errorResponse(error);
  }
}

// DELETE /api/admin/rooms/:id  (khusus pemilik)
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole("owner");
    const { id } = await params;
    const result = await deleteRoom(id);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
