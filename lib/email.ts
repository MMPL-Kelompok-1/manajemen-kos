import { ApiError } from "@/lib/errors";
import { siteConfig } from "@/lib/site";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: {
  to: string;
  name: string;
  resetUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError("Layanan email (RESEND_API_KEY / EMAIL_FROM) belum dikonfigurasi.", 500);
    }
    console.info(`[DEV EMAIL] Reset sandi untuk ${to}: ${resetUrl}`);
    return;
  }

  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  const safeSite = escapeHtml(siteConfig.name);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `Reset kata sandi ${siteConfig.name}`,
      text: [
        `Halo ${name},`,
        "",
        `Kami menerima permintaan reset kata sandi untuk akun ${siteConfig.name} Anda.`,
        `Buka tautan berikut (berlaku 1 jam): ${resetUrl}`,
        "",
        "Jika Anda tidak meminta reset kata sandi, abaikan email ini.",
      ].join("\n"),
      html: `
        <p>Halo ${safeName},</p>
        <p>Kami menerima permintaan reset kata sandi untuk akun ${safeSite} Anda.</p>
        <p><a href="${safeUrl}">Klik di sini untuk mengatur ulang kata sandi</a> (tautan berlaku 1 jam).</p>
        <p>Jika Anda tidak meminta reset kata sandi, abaikan email ini.</p>
      `,
    }),
  });

  if (!response.ok) {
    throw new ApiError("Gagal mengirim email reset kata sandi.", 502);
  }
}
