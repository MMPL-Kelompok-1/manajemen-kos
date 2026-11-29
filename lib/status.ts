// Satu-satunya tempat penurunan status pembayaran dan status penghuni.
import {
  OrderStatusEnum,
  PaymentStatusEnum,
  type Order as PrismaOrder,
  type Payment as PrismaPayment,
} from "@prisma/client";
import { addOneMonth } from "@/lib/format";
import type { PaymentStatus } from "@/lib/payment";
import type { KosStatus } from "@/lib/types";

type PaymentLike = Pick<PrismaPayment, "status" | "method" | "paid_at" | "expired_at">;
type OrderLike = Pick<PrismaOrder, "status"> & { end_date?: Date };

export const MANUAL_TRANSFER = "manual_transfer";

export function derivePaymentStatus(
  payment: PaymentLike,
  order: OrderLike,
  now: Date = new Date(),
): PaymentStatus {
  if (payment.status === PaymentStatusEnum.paid) {
    return order.status === OrderStatusEnum.confirmed || order.status === OrderStatusEnum.completed
      ? "lunas"
      : "menunggu_konfirmasi";
  }
  if (order.status === OrderStatusEnum.cancelled) {
    return "dibatalkan";
  }
  if (payment.method === MANUAL_TRANSFER && order.status === OrderStatusEnum.pending) {
    return "menunggu_konfirmasi";
  }
  if (payment.expired_at <= now) {
    return "kedaluwarsa";
  }
  return "menunggu_pembayaran";
}

export type TenantStatusSummary<P extends PaymentLike> = {
  status: KosStatus;
  latestPayment: P | null;
  paymentStatus: PaymentStatus | null;
  lastPaidAt: string | null;
  dueAt: string | null;
};

// `orders` harus urut dari yang paling lama (created_at asc).
export function deriveTenantStatus<P extends PaymentLike>(
  orders: (OrderLike & { payments: P[] })[],
  now: Date = new Date(),
): TenantStatusSummary<P> {
  const latestOrder = orders[orders.length - 1] ?? null;
  const latestPayment =
    latestOrder?.payments.reduce<P | null>(
      (latest, payment) =>
        !latest || payment.expired_at.getTime() > latest.expired_at.getTime() ? payment : latest,
      null,
    ) ?? null;
  const paymentStatus =
    latestOrder && latestPayment ? derivePaymentStatus(latestPayment, latestOrder, now) : null;

  let lastPaid: Date | null = null;
  let latestConfirmedEndDate: Date | null = null;
  let hasConfirmed = false;
  for (const order of orders) {
    if (order.status === OrderStatusEnum.confirmed) {
      hasConfirmed = true;
      if (order.end_date && (!latestConfirmedEndDate || order.end_date > latestConfirmedEndDate)) {
        latestConfirmedEndDate = order.end_date;
      }
    }
    for (const payment of order.payments) {
      if (derivePaymentStatus(payment, order, now) !== "lunas" || !payment.paid_at) continue;
      if (!lastPaid || payment.paid_at > lastPaid) lastPaid = payment.paid_at;
    }
  }
  const lastPaidAt = lastPaid?.toISOString() ?? null;
  const dueAt = latestConfirmedEndDate
    ? latestConfirmedEndDate.toISOString()
    : hasConfirmed && lastPaidAt
      ? addOneMonth(lastPaidAt)
      : null;

  let status: KosStatus;
  if (
    !latestOrder ||
    !latestPayment ||
    latestOrder.status === OrderStatusEnum.cancelled ||
    latestOrder.status === OrderStatusEnum.completed ||
    paymentStatus === "kedaluwarsa"
  ) {
    status = hasConfirmed
      ? dueAt && dueAt < now.toISOString()
        ? "terlambat"
        : "lunas"
      : "belum_pilih_kos";
  } else if (paymentStatus === "lunas") {
    status = dueAt && dueAt < now.toISOString() ? "terlambat" : "lunas";
  } else if (paymentStatus === "menunggu_konfirmasi") {
    status = "menunggu_konfirmasi";
  } else {
    status = "belum_bayar";
  }

  return { status, latestPayment, paymentStatus, lastPaidAt, dueAt };
}
