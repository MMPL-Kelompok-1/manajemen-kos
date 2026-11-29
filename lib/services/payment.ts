import { OrderStatusEnum, PaymentStatusEnum, RoomStatusEnum } from "@prisma/client";
import { ApiError } from "@/lib/errors";
import { roomDisplayName, toPayment } from "@/lib/mappers";
import { prisma } from "@/lib/prisma";
import { MANUAL_TRANSFER } from "@/lib/status";
import { isSafeImageUrl } from "@/lib/storage";
import type { Payment } from "@/lib/types";

const PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

function hasActivePendingPayment(
  order: { status: OrderStatusEnum; payments: { status: PaymentStatusEnum; method: string | null; expired_at: Date }[] },
  now: Date,
): boolean {
  return (
    order.status === OrderStatusEnum.pending &&
    order.payments.some(
      (payment) =>
        payment.status === PaymentStatusEnum.unpaid &&
        (payment.method === MANUAL_TRANSFER || payment.expired_at > now),
    )
  );
}

export async function createPayment(registrationId: string, kosId: string) {
  return prisma.$transaction(
    async (tx) => {
      const now = new Date();
      const orders = await tx.order.findMany({
        where: { client_id: registrationId },
        include: { payments: true },
        orderBy: { created_at: "asc" },
      });
      if (orders.some((order) => hasActivePendingPayment(order, now))) {
        throw new ApiError("Anda masih memiliki pembayaran yang belum selesai.", 409);
      }

      const expiredPendingIds = orders
        .filter((order) => order.status === OrderStatusEnum.pending && !hasActivePendingPayment(order, now))
        .map((order) => order.id);
      if (expiredPendingIds.length > 0) {
        await tx.order.updateMany({
          where: { id: { in: expiredPendingIds } },
          data: { status: OrderStatusEnum.cancelled },
        });
      }

      const room = await tx.room.findUnique({ where: { id: kosId } });
      if (!room) throw new ApiError("Kamar tidak ditemukan", 404);

      const existingConfirmedOrder = orders.findLast(
        (order) => order.status === OrderStatusEnum.confirmed,
      );
      if (existingConfirmedOrder && existingConfirmedOrder.room_id !== room.id) {
        throw new ApiError("Anda sudah menempati kamar lain.", 409);
      }
      if (!existingConfirmedOrder) {
        if (room.status !== RoomStatusEnum.available) {
          throw new ApiError("Maaf, kamar ini sudah penuh / tidak tersedia", 409);
        }
        const conflictingOrder = await tx.order.findFirst({
          where: {
            room_id: room.id,
            client_id: { not: registrationId },
            status: OrderStatusEnum.pending,
            payments: {
              some: {
                status: PaymentStatusEnum.unpaid,
                OR: [{ method: MANUAL_TRANSFER }, { expired_at: { gt: now } }],
              },
            },
          },
          select: { id: true },
        });
        if (conflictingOrder) {
          throw new ApiError("Maaf, kamar ini sedang dipesan oleh calon penghuni lain.", 409);
        }
      }

      const startDate =
        existingConfirmedOrder && existingConfirmedOrder.end_date > now
          ? new Date(existingConfirmedOrder.end_date)
          : new Date(now);
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 1);
      const order = await tx.order.create({
        data: {
          client_id: registrationId,
          room_id: room.id,
          start_date: startDate,
          end_date: endDate,
          status: OrderStatusEnum.pending,
          payments: {
            create: {
              status: PaymentStatusEnum.unpaid,
              amount: room.price,
              expired_at: new Date(now.getTime() + PAYMENT_WINDOW_MS),
            },
          },
        },
        include: { payments: true },
      });
      const payment = order.payments[0];
      if (!payment) throw new Error("Payment tidak berhasil dibuat.");

      return { payment: toPayment(payment, order, now), kosName: roomDisplayName(room) };
    },
    { isolationLevel: "Serializable" },
  );
}

// Penghuni menandai tagihannya sudah ditransfer. Update dilakukan dengan satu
// updateMany bersyarat agar tidak ada celah antara pengecekan dan penulisan.
export async function markPaymentPaid(
  paymentId: string,
  registrationId: string,
  proofUrl?: string | null,
): Promise<Payment> {
  const now = new Date();
  let safeProofUrl: string | undefined;
  if (proofUrl) {
    const trimmed = proofUrl.trim();
    if (!isSafeImageUrl(trimmed)) {
      throw new ApiError("URL bukti transfer tidak valid", 400);
    }
    safeProofUrl = trimmed;
  }

  const { count } = await prisma.payment.updateMany({
    where: {
      id: paymentId,
      status: PaymentStatusEnum.unpaid,
      expired_at: { gt: now },
      order: { client_id: registrationId, status: OrderStatusEnum.pending },
    },
    data: {
      method: MANUAL_TRANSFER,
      ...(safeProofUrl ? { proof_url: safeProofUrl } : {}),
    },
  });

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { order: true },
  });
  if (!payment || payment.order.client_id !== registrationId) {
    throw new ApiError("Pembayaran tidak ditemukan", 404);
  }
  if (count === 0 && payment.status === PaymentStatusEnum.unpaid) {
    if (payment.expired_at <= now) throw new ApiError("Waktu pembayaran sudah habis", 409);
    if (payment.order.status !== OrderStatusEnum.pending) {
      throw new ApiError("Pembayaran ini sudah tidak aktif", 409);
    }
  }
  return toPayment(payment, payment.order, now);
}

export async function confirmPayment(paymentId: string, ownerId: string): Promise<Payment> {
  return prisma.$transaction(
    async (tx) => {
      const owner = await tx.user.findFirst({ where: { id: ownerId, role: "owner" } });
      if (!owner) throw new ApiError("Unauthorized", 403);

      const now = new Date();
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { order: { include: { room: true } } },
      });
      if (!payment) throw new ApiError("Pembayaran tidak ditemukan", 404);
      if (payment.status !== PaymentStatusEnum.unpaid) {
        throw new ApiError("Pembayaran ini sudah diproses", 409);
      }
      if (payment.order.status !== OrderStatusEnum.pending) {
        throw new ApiError("Pesanan ini sudah tidak menunggu konfirmasi", 409);
      }
      if (payment.method !== MANUAL_TRANSFER) {
        throw new ApiError("Client belum mengirim konfirmasi pembayaran", 409);
      }
      if (payment.order.room.status === RoomStatusEnum.maintenance) {
        throw new ApiError("Kamar sedang dalam perawatan", 409);
      }
      if (payment.order.room.status === RoomStatusEnum.occupied) {
        const activeOccupant = await tx.order.findFirst({
          where: { room_id: payment.order.room_id, status: OrderStatusEnum.confirmed },
          orderBy: { created_at: "desc" },
          select: { client_id: true },
        });
        if (!activeOccupant || activeOccupant.client_id !== payment.order.client_id) {
          throw new ApiError("Kamar ini sudah ditempati penghuni lain.", 409);
        }
      }

      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: { status: PaymentStatusEnum.paid, paid_at: now },
      });
      const order = await tx.order.update({
        where: { id: payment.order_id },
        data: { status: OrderStatusEnum.confirmed },
      });
      await tx.room.update({
        where: { id: order.room_id },
        data: { status: RoomStatusEnum.occupied },
      });
      await tx.order.updateMany({
        where: {
          room_id: order.room_id,
          id: { not: order.id },
          client_id: { not: order.client_id },
          status: OrderStatusEnum.pending,
        },
        data: { status: OrderStatusEnum.cancelled },
      });
      return toPayment(updatedPayment, order, now);
    },
    { isolationLevel: "Serializable" },
  );
}

export async function rejectPayment(paymentId: string, ownerId: string): Promise<Payment> {
  return prisma.$transaction(
    async (tx) => {
      const owner = await tx.user.findFirst({ where: { id: ownerId, role: "owner" } });
      if (!owner) throw new ApiError("Unauthorized", 403);

      const now = new Date();
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { order: true },
      });
      if (!payment) throw new ApiError("Pembayaran tidak ditemukan", 404);
      if (payment.status !== PaymentStatusEnum.unpaid) {
        throw new ApiError("Pembayaran ini sudah diproses", 409);
      }
      if (payment.order.status !== OrderStatusEnum.pending) {
        throw new ApiError("Pesanan ini sudah tidak menunggu konfirmasi", 409);
      }
      if (payment.method !== MANUAL_TRANSFER) {
        throw new ApiError("Client belum mengirim konfirmasi pembayaran", 409);
      }

      const updatedOrder = await tx.order.update({
        where: { id: payment.order_id },
        data: { status: OrderStatusEnum.cancelled },
      });
      return toPayment(payment, updatedOrder, now);
    },
    { isolationLevel: "Serializable" },
  );
}

export async function cancelPayment(paymentId: string, registrationId: string): Promise<Payment> {
  return prisma.$transaction(
    async (tx) => {
      const now = new Date();
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { order: true },
      });
      if (!payment || payment.order.client_id !== registrationId) {
        throw new ApiError("Pembayaran tidak ditemukan", 404);
      }
      if (
        payment.status !== PaymentStatusEnum.unpaid ||
        payment.order.status !== OrderStatusEnum.pending
      ) {
        throw new ApiError("Tagihan ini sudah tidak dapat dibatalkan", 409);
      }
      if (payment.method === MANUAL_TRANSFER) {
        throw new ApiError("Pembayaran yang sedang dikonfirmasi pemilik tidak dapat dibatalkan", 409);
      }

      const updatedOrder = await tx.order.update({
        where: { id: payment.order_id },
        data: { status: OrderStatusEnum.cancelled },
      });
      return toPayment(payment, updatedOrder, now);
    },
    { isolationLevel: "Serializable" },
  );
}
