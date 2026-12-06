import test from "node:test";
import assert from "node:assert/strict";
import type { OrderStatusEnum, PaymentStatusEnum } from "@prisma/client";
import { derivePaymentStatus, deriveTenantStatus, MANUAL_TRANSFER } from "@/lib/status";

type TestOrder = {
  status: OrderStatusEnum;
  end_date: Date;
  payments: {
    status: PaymentStatusEnum;
    method: string | null;
    paid_at: Date | null;
    expired_at: Date;
  }[];
};

const now = new Date("2026-11-30T10:00:00.000Z");
const past = new Date("2026-11-29T10:00:00.000Z");
const future = new Date("2026-12-01T10:00:00.000Z");
const endNextMonth = new Date("2026-12-30T10:00:00.000Z");
const endPastMonth = new Date("2026-11-15T10:00:00.000Z");

test("derivePaymentStatus menurunkan semua status pembayaran dengan benar", () => {
  assert.equal(
    derivePaymentStatus(
      { status: "unpaid", method: null, paid_at: null, expired_at: future },
      { status: "pending" },
      now,
    ),
    "menunggu_pembayaran",
  );

  assert.equal(
    derivePaymentStatus(
      { status: "unpaid", method: null, paid_at: null, expired_at: past },
      { status: "pending" },
      now,
    ),
    "kedaluwarsa",
  );

  assert.equal(
    derivePaymentStatus(
      { status: "unpaid", method: MANUAL_TRANSFER, paid_at: null, expired_at: past },
      { status: "pending" },
      now,
    ),
    "menunggu_konfirmasi",
  );

  assert.equal(
    derivePaymentStatus(
      { status: "unpaid", method: null, paid_at: null, expired_at: future },
      { status: "cancelled" },
      now,
    ),
    "dibatalkan",
  );

  assert.equal(
    derivePaymentStatus(
      { status: "paid", method: MANUAL_TRANSFER, paid_at: past, expired_at: past },
      { status: "confirmed" },
      now,
    ),
    "lunas",
  );

  assert.equal(
    derivePaymentStatus(
      { status: "paid", method: MANUAL_TRANSFER, paid_at: past, expired_at: past },
      { status: "completed" },
      now,
    ),
    "lunas",
  );
});

test("deriveTenantStatus: tanpa order atau baru pending/menunggu konfirmasi", () => {
  const empty = deriveTenantStatus([], now);
  assert.equal(empty.status, "belum_pilih_kos");
  assert.equal(empty.dueAt, null);

  const pendingUnpaid = deriveTenantStatus(
    [
      {
        status: "pending",
        end_date: endNextMonth,
        payments: [{ status: "unpaid", method: null, paid_at: null, expired_at: future }],
      },
    ],
    now,
  );
  assert.equal(pendingUnpaid.status, "belum_bayar");

  const pendingConfirm = deriveTenantStatus(
    [
      {
        status: "pending",
        end_date: endNextMonth,
        payments: [{ status: "unpaid", method: MANUAL_TRANSFER, paid_at: null, expired_at: past }],
      },
    ],
    now,
  );
  assert.equal(pendingConfirm.status, "menunggu_konfirmasi");
});

test("deriveTenantStatus: lunas, terlambat, perpanjangan batal/kedaluwarsa, dan check-out", () => {
  const confirmedActive: TestOrder = {
    status: "confirmed",
    end_date: endNextMonth,
    payments: [{ status: "paid", method: MANUAL_TRANSFER, paid_at: past, expired_at: past }],
  };

  const active = deriveTenantStatus([confirmedActive], now);
  assert.equal(active.status, "lunas");
  assert.equal(active.dueAt, endNextMonth.toISOString());

  const overdue = deriveTenantStatus(
    [
      {
        status: "confirmed",
        end_date: endPastMonth,
        payments: [{ status: "paid", method: MANUAL_TRANSFER, paid_at: endPastMonth, expired_at: endPastMonth }],
      },
    ],
    now,
  );
  assert.equal(overdue.status, "terlambat");
  assert.equal(overdue.dueAt, endPastMonth.toISOString());

  // Penghuni aktif yang membatalkan/membiarkan tagihan perpanjangan kedaluwarsa tetap berstatus lunas
  const cancelledRenewal = deriveTenantStatus(
    [
      confirmedActive,
      {
        status: "cancelled",
        end_date: endNextMonth,
        payments: [{ status: "unpaid", method: null, paid_at: null, expired_at: future }],
      },
    ],
    now,
  );
  assert.equal(cancelledRenewal.status, "lunas");
  assert.equal(cancelledRenewal.dueAt, endNextMonth.toISOString());

  const expiredRenewal = deriveTenantStatus(
    [
      confirmedActive,
      {
        status: "pending",
        end_date: endNextMonth,
        payments: [{ status: "unpaid", method: null, paid_at: null, expired_at: past }],
      },
    ],
    now,
  );
  assert.equal(expiredRenewal.status, "lunas");

  // Setelah check-out (completed), penghuni kembali bebas memilih kos dan dueAt null
  const checkedOut = deriveTenantStatus(
    [
      {
        status: "completed",
        end_date: now,
        payments: [{ status: "paid", method: MANUAL_TRANSFER, paid_at: past, expired_at: past }],
      },
    ],
    now,
  );
  assert.equal(checkedOut.status, "belum_pilih_kos");
  assert.equal(checkedOut.dueAt, null);
});
