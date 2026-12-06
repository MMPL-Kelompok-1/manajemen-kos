import { createHash, randomBytes } from "node:crypto";
import { OrderStatusEnum, RoleEnum } from "@prisma/client";
import { sendPasswordResetEmail } from "@/lib/email";
import { ApiError } from "@/lib/errors";
import { toAccount } from "@/lib/mappers";
import { hashPassword, verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/lib/site";
import type { AccountInfo } from "@/lib/types";
import { EMAIL_RE, MIN_PASSWORD, PHONE_RE, cleanString } from "@/lib/validation";

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function registerAccount(input: Record<string, unknown>): Promise<AccountInfo> {
  const name = cleanString(input.name);
  const email = cleanString(input.email).toLowerCase();
  const phone = cleanString(input.phone);
  const password = cleanString(input.password);

  if (!name) throw new ApiError("Nama lengkap wajib diisi", 400);
  if (!email || !EMAIL_RE.test(email)) {
    throw new ApiError("Format email tidak valid", 400);
  }
  if (!phone || !PHONE_RE.test(phone)) {
    throw new ApiError("Format nomor HP tidak valid (harus diawali 08/628, 10-13 digit)", 400);
  }
  if (!password || password.length < MIN_PASSWORD) {
    throw new ApiError(`Kata sandi minimal ${MIN_PASSWORD} karakter`, 400);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ApiError("Email sudah terdaftar", 409);

  const user = await prisma.user.create({
    data: { name, email, phone, password: await hashPassword(password), role: RoleEnum.client },
  });
  return toAccount(user);
}

export async function authenticateAccount(input: Record<string, unknown>): Promise<AccountInfo> {
  const email = cleanString(input.email).toLowerCase();
  const password = cleanString(input.password);
  if (!email || !password) throw new ApiError("Email dan kata sandi wajib diisi", 400);

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      orders: {
        where: { status: OrderStatusEnum.confirmed },
        include: { room: true },
        take: 1,
        orderBy: { created_at: "desc" },
      },
    },
  });
  if (!user || !(await verifyPassword(password, user.password))) {
    throw new ApiError("Email atau kata sandi salah", 401);
  }
  return toAccount(user, user.orders[0]?.room.room_number ?? null);
}

export async function changePassword(
  userId: string,
  input: Record<string, unknown>,
): Promise<{ ok: true }> {
  const currentPassword = cleanString(input.currentPassword);
  const newPassword = cleanString(input.newPassword);

  if (!currentPassword || !newPassword) {
    throw new ApiError("Kata sandi saat ini dan kata sandi baru wajib diisi", 400);
  }
  if (newPassword.length < MIN_PASSWORD) {
    throw new ApiError(`Kata sandi baru minimal ${MIN_PASSWORD} karakter`, 400);
  }
  if (newPassword === currentPassword) {
    throw new ApiError("Kata sandi baru harus berbeda dari kata sandi saat ini", 400);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !(await verifyPassword(currentPassword, user.password))) {
    throw new ApiError("Kata sandi saat ini salah", 401);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { password: await hashPassword(newPassword) },
  });
  return { ok: true };
}

export async function requestPasswordReset(
  input: Record<string, unknown>,
): Promise<{ ok: true }> {
  const email = cleanString(input.email).toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    throw new ApiError("Format email tidak valid", 400);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    return { ok: true };
  }

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { user_id: user.id, used_at: null },
      data: { used_at: now },
    });
    await tx.passwordResetToken.create({
      data: {
        user_id: user.id,
        token_hash: tokenHash,
        expires_at: expiresAt,
      },
    });
  });

  const resetUrl = `${siteConfig.url}/reset-sandi?token=${encodeURIComponent(rawToken)}`;
  await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });
  return { ok: true };
}

export async function resetPasswordWithToken(
  input: Record<string, unknown>,
): Promise<{ ok: true }> {
  const token = cleanString(input.token);
  const newPassword = cleanString(input.newPassword);

  if (!token) {
    throw new ApiError("Token reset kata sandi wajib diisi", 400);
  }
  if (!newPassword || newPassword.length < MIN_PASSWORD) {
    throw new ApiError(`Kata sandi baru minimal ${MIN_PASSWORD} karakter`, 400);
  }

  const tokenHash = hashResetToken(token);
  const now = new Date();

  const record = await prisma.passwordResetToken.findUnique({
    where: { token_hash: tokenHash },
    select: { id: true, user_id: true, used_at: true, expires_at: true },
  });
  if (!record || record.used_at !== null || record.expires_at <= now) {
    throw new ApiError("Tautan reset kata sandi tidak valid atau sudah kedaluwarsa", 400);
  }

  const nextPasswordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.passwordResetToken.updateMany({
      where: { id: record.id, used_at: null, expires_at: { gt: now } },
      data: { used_at: now },
    });
    if (count === 0) {
      throw new ApiError("Tautan reset kata sandi tidak valid atau sudah kedaluwarsa", 400);
    }
    await tx.user.update({
      where: { id: record.user_id },
      data: { password: nextPasswordHash },
    });
  });

  return { ok: true };
}
