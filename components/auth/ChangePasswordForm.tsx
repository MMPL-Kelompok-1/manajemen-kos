"use client";

import { useState, type FormEvent } from "react";
import Notice from "@/components/ui/Notice";
import { errorMessage, postJson } from "@/lib/client/http";

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess(false);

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
      await postJson("/api/auth/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (err) {
      setError(errorMessage(err, "Gagal mengubah kata sandi."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="ubah-sandi-title" className="surface-raised p-5 sm:p-6">
      <h2 id="ubah-sandi-title" className="text-title">
        Ubah kata sandi
      </h2>
      <p className="mt-1 text-sm text-ink-11">
        Gunakan kata sandi yang kuat dan minimal 8 karakter untuk menjaga keamanan akun.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 max-w-md space-y-4">
        <label className="block">
          <span className="field-label">Kata sandi saat ini</span>
          <input
            required
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="field"
          />
        </label>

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
        {success && <Notice tone="green">Kata sandi berhasil diperbarui.</Notice>}

        <button type="submit" disabled={loading} className="btn btn-primary">
          {loading ? "Menyimpan…" : "Simpan kata sandi"}
        </button>
      </form>
    </section>
  );
}
