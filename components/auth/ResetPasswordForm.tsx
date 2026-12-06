"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Notice from "@/components/ui/Notice";
import { errorMessage, postJson } from "@/lib/client/http";

export default function ResetPasswordForm({ token }: { token: string }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!token) {
      setError("Token reset tidak ditemukan. Minta tautan reset baru.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok");
      return;
    }

    setLoading(true);
    try {
      await postJson("/api/auth/reset-password", { token, newPassword });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Gagal mengatur ulang kata sandi."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[464px] px-5 py-12 sm:py-20">
      <div className="surface-raised rounded-container p-5 sm:p-8">
        <h1 className="text-title">Atur ulang kata sandi</h1>
        <p className="mt-1.5 text-sm text-ink-11">
          Masukkan kata sandi baru minimal 8 karakter untuk akun Anda.
        </p>

        {done ? (
          <div className="mt-5 space-y-4">
            <Notice tone="green">
              Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.
            </Notice>
            <Link href="/login" className="btn btn-primary w-full max-md:h-11">
              Masuk sekarang
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block">
              <span className="field-label">Kata sandi baru</span>
              <input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="field"
              />
            </label>

            <label className="block">
              <span className="field-label">Konfirmasi kata sandi baru</span>
              <input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                placeholder="Ulangi kata sandi baru"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="field"
              />
            </label>

            {error && <Notice tone="red">{error}</Notice>}

            <button type="submit" disabled={loading || !token} className="btn btn-primary w-full max-md:h-11">
              {loading ? "Menyimpan…" : "Simpan kata sandi baru"}
            </button>

            {!token && (
              <p className="text-center text-sm text-ink-11">
                Tautan tidak lengkap.{" "}
                <Link href="/lupa-sandi" className="underline underline-offset-4 hover:text-ink-12">
                  Minta tautan baru
                </Link>
              </p>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
