"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Notice from "@/components/ui/Notice";
import { errorMessage, postJson } from "@/lib/client/http";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSent(false);
    try {
      await postJson("/api/auth/forgot-password", { email });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, "Gagal memproses permintaan."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[464px] px-5 py-12 sm:py-20">
      <div className="surface-raised rounded-container p-5 sm:p-8">
        <h1 className="text-title">Lupa kata sandi</h1>
        <p className="mt-1.5 text-sm text-ink-11">
          Masukkan alamat email akunmu. Jika terdaftar, kami akan mengirimkan tautan reset kata sandi.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className="field-label">Email</span>
            <input
              required
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </label>

          {error && <Notice tone="red">{error}</Notice>}
          {sent && (
            <Notice tone="green">
              Jika email terdaftar, tautan reset kata sandi telah dikirim. Periksa kotak masuk atau folder spam.
            </Notice>
          )}

          <button type="submit" disabled={loading} className="btn btn-primary w-full max-md:h-11">
            {loading ? "Mengirim…" : "Kirim tautan reset"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-ink-11">
          <Link href="/login" className="underline underline-offset-4 hover:text-ink-12">
            Kembali ke halaman masuk
          </Link>
        </p>
      </div>
    </main>
  );
}
