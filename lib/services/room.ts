import { OrderStatusEnum, PaymentStatusEnum, Prisma, RoomStatusEnum } from "@prisma/client";
import { connection } from "next/server";
import { ApiError } from "@/lib/errors";
import { roomDisplayName, toAccount, toRoomAsKos } from "@/lib/mappers";
import { prisma } from "@/lib/prisma";
import { MANUAL_TRANSFER } from "@/lib/status";
import { isSafeImageUrl } from "@/lib/storage";
import type { AccountInfo, Kos, RoomManagementData, RoomUnitStatus } from "@/lib/types";
import { cleanString } from "@/lib/validation";

const ROOM_NUMBER_MAX = 20;
const ROOM_NAME_MAX = 80;
const ROOM_PRICE_MAX = 100_000_000;
const ROOM_PHOTOS_MAX = 10;
const ROOM_NUMBER_TAKEN = "Nomor kamar sudah dipakai";

function activePendingOrders(now: Date) {
  return {
    where: {
      status: OrderStatusEnum.pending,
      payments: {
        some: {
          status: PaymentStatusEnum.unpaid,
          OR: [{ method: MANUAL_TRANSFER }, { expired_at: { gt: now } }],
        },
      },
    },
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function getKosList(): Promise<Kos[]> {
  await connection();
  const rooms = await prisma.room.findMany({
    include: { orders: activePendingOrders(new Date()) },
    orderBy: { room_number: "asc" },
  });
  return rooms.map((room) => toRoomAsKos(room, room.orders.length > 0));
}

export async function getKos(id: string): Promise<Kos | null> {
  const room = await prisma.room.findUnique({
    where: { id },
    include: { orders: activePendingOrders(new Date()) },
  });
  return room ? toRoomAsKos(room, room.orders.length > 0) : null;
}

export async function setRoomNumber(
  registrationId: string,
  value: unknown,
  ownerId: string,
): Promise<AccountInfo> {
  const roomNumber = cleanString(value);
  if (!roomNumber) throw new ApiError("Nomor kamar wajib diisi", 400);
  if (roomNumber.length > ROOM_NUMBER_MAX) {
    throw new ApiError(`Nomor kamar maksimal ${ROOM_NUMBER_MAX} karakter`, 400);
  }

  return prisma.$transaction(
    async (tx) => {
      const owner = await tx.user.findFirst({ where: { id: ownerId, role: "owner" } });
      if (!owner) throw new ApiError("Unauthorized", 403);

      const user = await tx.user.findUnique({
        where: { id: registrationId },
        include: {
          orders: {
            where: { status: { not: OrderStatusEnum.cancelled } },
            orderBy: { created_at: "desc" },
            take: 1,
            include: { room: true },
          },
        },
      });
      if (!user) throw new ApiError("Penghuni tidak ditemukan", 404);
      const latestOrder = user.orders[0];
      if (!latestOrder) throw new ApiError("Penghuni belum memiliki kamar aktif", 409);

      if (roomNumber === latestOrder.room.room_number) {
        return toAccount(user, roomNumber);
      }

      const targetRoom = await tx.room.findUnique({ where: { room_number: roomNumber } });
      if (!targetRoom) throw new ApiError("Nomor kamar tidak ditemukan", 404);
      if (targetRoom.status !== RoomStatusEnum.available) {
        throw new ApiError("Kamar tujuan tidak tersedia", 409);
      }

      const now = new Date();
      const conflictingOrder = await tx.order.findFirst({
        where: {
          room_id: targetRoom.id,
          client_id: { not: user.id },
          ...activePendingOrders(now).where,
        },
        select: { id: true },
      });
      if (conflictingOrder) {
        throw new ApiError("Kamar tujuan sedang dipesan calon penghuni lain", 409);
      }

      await tx.order.update({
        where: { id: latestOrder.id },
        data: { room_id: targetRoom.id },
      });

      if (latestOrder.status === OrderStatusEnum.confirmed) {
        await tx.room.update({
          where: { id: targetRoom.id },
          data: { status: RoomStatusEnum.occupied },
        });
        const otherConfirmed = await tx.order.findFirst({
          where: {
            room_id: latestOrder.room_id,
            status: OrderStatusEnum.confirmed,
            client_id: { not: user.id },
          },
          select: { id: true },
        });
        if (!otherConfirmed) {
          await tx.room.update({
            where: { id: latestOrder.room_id },
            data: { status: RoomStatusEnum.available },
          });
        }
      }

      return toAccount(user, targetRoom.room_number);
    },
    { isolationLevel: "Serializable" },
  );
}

function optionalText(value: unknown, label: string, max: number): string | null {
  const text = cleanString(value);
  if (text.length > max) throw new ApiError(`${label} maksimal ${max} karakter`, 400);
  return text || null;
}

function parseRoomInput(input: Record<string, unknown>) {
  const roomNumber = cleanString(input.roomNumber);
  if (!roomNumber || roomNumber.length > ROOM_NUMBER_MAX) {
    throw new ApiError(`Nomor kamar wajib diisi, maksimal ${ROOM_NUMBER_MAX} karakter`, 400);
  }
  const name = cleanString(input.name);
  if (!name || name.length > ROOM_NAME_MAX) {
    throw new ApiError(`Nama kamar wajib diisi, maksimal ${ROOM_NAME_MAX} karakter`, 400);
  }
  const area = cleanString(input.area);
  if (!area || area.length > 120) {
    throw new ApiError("Area wajib diisi, maksimal 120 karakter", 400);
  }
  const price = input.price;
  if (typeof price !== "number" || !Number.isInteger(price) || price <= 0 || price > ROOM_PRICE_MAX) {
    throw new ApiError("Harga harus bilangan bulat positif, maksimal Rp 100.000.000", 400);
  }

  let facilities: string[] = [];
  if (input.facilities !== undefined) {
    if (!Array.isArray(input.facilities) || input.facilities.length > 30) {
      throw new ApiError("Fasilitas harus berupa daftar (maksimal 30 item)", 400);
    }
    facilities = [
      ...new Set(input.facilities.map(cleanString).filter((item) => item.length > 0)),
    ];
    if (facilities.some((item) => item.length > 40)) {
      throw new ApiError("Nama fasilitas maksimal 40 karakter", 400);
    }
  }

  let photos: string[] = [];
  if (input.photos !== undefined) {
    if (!Array.isArray(input.photos) || input.photos.length > ROOM_PHOTOS_MAX) {
      throw new ApiError(`Foto maksimal ${ROOM_PHOTOS_MAX} item`, 400);
    }
    photos = [...new Set(input.photos.map(cleanString).filter((item) => item.length > 0))];
    if (photos.some((url) => !isSafeImageUrl(url))) {
      throw new ApiError("URL foto kamar tidak valid", 400);
    }
  }

  return {
    room_number: roomNumber,
    name,
    area,
    price,
    gender: optionalText(input.gender, "Jenis penghuni", 20),
    room_size: optionalText(input.roomSize, "Ukuran kamar", 20),
    bathroom: optionalText(input.bathroom, "Kamar mandi", 40),
    description: optionalText(input.description, "Deskripsi", 2000),
    facilities,
    photos,
  };
}

export async function createRoom(input: Record<string, unknown>): Promise<{ id: string }> {
  const parsed = parseRoomInput(input);
  const data: Prisma.RoomCreateInput = {
    ...parsed,
    status: RoomStatusEnum.available,
  };

  const taken = await prisma.room.findUnique({
    where: { room_number: parsed.room_number },
    select: { id: true },
  });
  if (taken) throw new ApiError(ROOM_NUMBER_TAKEN, 409);
  try {
    const room = await prisma.room.create({ data, select: { id: true } });
    return room;
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(ROOM_NUMBER_TAKEN, 409);
    throw error;
  }
}

const VALID_ROOM_STATUSES = new Set<string>(Object.values(RoomStatusEnum));

export async function updateRoom(
  roomId: string,
  input: Record<string, unknown>,
): Promise<{ id: string }> {
  const parsed = parseRoomInput(input);
  let requestedStatus: RoomStatusEnum | undefined;
  if (input.status !== undefined) {
    const statusText = cleanString(input.status);
    if (!VALID_ROOM_STATUSES.has(statusText)) {
      throw new ApiError("Status kamar tidak valid", 400);
    }
    requestedStatus = statusText as RoomStatusEnum;
  }

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.room.findUnique({ where: { id: roomId } });
      if (!existing) throw new ApiError("Kamar tidak ditemukan", 404);

      if (parsed.room_number !== existing.room_number) {
        const taken = await tx.room.findFirst({
          where: { room_number: parsed.room_number, id: { not: roomId } },
          select: { id: true },
        });
        if (taken) throw new ApiError(ROOM_NUMBER_TAKEN, 409);
      }

      if (
        requestedStatus &&
        existing.status === RoomStatusEnum.occupied &&
        requestedStatus !== RoomStatusEnum.occupied
      ) {
        const activeOrder = await tx.order.findFirst({
          where: { room_id: roomId, status: OrderStatusEnum.confirmed },
          select: { id: true },
        });
        if (activeOrder) {
          throw new ApiError(
            "Kamar masih ditempati penghuni aktif. Gunakan fitur Check-out di halaman detail penghuni.",
            409,
          );
        }
      }

      try {
        await tx.room.update({
          where: { id: roomId },
          data: {
            ...parsed,
            ...(requestedStatus ? { status: requestedStatus } : {}),
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new ApiError(ROOM_NUMBER_TAKEN, 409);
        throw error;
      }

      return { id: roomId };
    },
    { isolationLevel: "Serializable" },
  );
}

export async function deleteRoom(roomId: string): Promise<{ ok: true }> {
  const room = await prisma.room.findUnique({ where: { id: roomId }, select: { id: true } });
  if (!room) throw new ApiError("Kamar tidak ditemukan", 404);

  const orderCount = await prisma.order.count({ where: { room_id: roomId } });
  if (orderCount > 0) {
    throw new ApiError(
      "Kamar tidak dapat dihapus karena sudah memiliki riwayat pesanan. Ubah status ke Perawatan jika tidak disewakan.",
      409,
    );
  }

  await prisma.room.delete({ where: { id: roomId } });
  return { ok: true };
}

function toUnitStatus(status: RoomStatusEnum): RoomUnitStatus {
  if (status === RoomStatusEnum.occupied) return "TERISI";
  if (status === RoomStatusEnum.available) return "SIAP HUNI";
  return "PERAWATAN";
}

export async function getRoomManagementData(): Promise<RoomManagementData> {
  const rooms = await prisma.room.findMany({
    orderBy: { room_number: "asc" },
    include: {
      orders: {
        where: { status: OrderStatusEnum.confirmed },
        orderBy: { end_date: "desc" },
        take: 1,
        include: { client: { select: { name: true } } },
      },
    },
  });

  let occupiedRooms = 0;
  let availableRooms = 0;
  let potentialRevenue = 0;
  const typeMap = new Map<string, RoomManagementData["roomTypes"][number]>();

  const units: RoomManagementData["units"] = rooms.map((room) => {
    const price = room.price.toNumber();
    potentialRevenue += price;
    const status = toUnitStatus(room.status);
    if (status === "TERISI") occupiedRooms++;
    if (status === "SIAP HUNI") availableRooms++;

    const latestOrder = room.orders[0];
    // Lantai diambil dari awal area, misal "Lantai 1 - Sayap Timur" menjadi "Lantai 1".
    const floor = room.area ? room.area.split("-")[0].trim() : "Lantai 1";
    const typeName = roomDisplayName(room);

    const preferredImage =
      room.photos.find((p) => p.startsWith("https://") || p.startsWith("/uploads/")) ??
      room.photos[0] ??
      "";
    const isUploadedOrExternal = (url: string) =>
      url.startsWith("https://") || url.startsWith("/uploads/");

    const existing = typeMap.get(typeName);
    if (existing) {
      existing.total++;
      if (status === "SIAP HUNI") existing.available++;
      if (
        preferredImage &&
        (!existing.image ||
          (!isUploadedOrExternal(existing.image) && isUploadedOrExternal(preferredImage)))
      ) {
        existing.image = preferredImage;
      }
    } else {
      typeMap.set(typeName, {
        id: room.id,
        name: typeName,
        price,
        available: status === "SIAP HUNI" ? 1 : 0,
        total: 1,
        size: room.room_size || "3 x 4 m",
        floor: floor.replace("Lantai", "Lt."),
        image: preferredImage,
        facilities: room.facilities,
      });
    }

    return {
      id: room.id,
      number: room.room_number,
      type: typeName,
      floor,
      area: room.area ?? "",
      gender: room.gender ?? "",
      roomSize: room.room_size ?? "",
      bathroom: room.bathroom ?? "",
      description: room.description ?? "",
      facilities: room.facilities,
      photos: room.photos,
      price,
      status,
      rawStatus: room.status,
      tenantName: latestOrder?.client.name,
      dueDate: latestOrder?.end_date.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      notes:
        status === "SIAP HUNI"
          ? "Kamar Kosong - Bersih & Siap Check-in"
          : status === "PERAWATAN"
            ? "Sedang Pemeliharaan"
            : undefined,
    };
  });

  const totalRooms = rooms.length;
  return {
    stats: {
      totalRooms,
      occupiedRooms,
      availableRooms,
      occupancyRate: totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 1000) / 10 : 0,
      potentialRevenue,
    },
    roomTypes: Array.from(typeMap.values()),
    units,
  };
}
