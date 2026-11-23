"use client";

import { motion } from "motion/react";

// Hanya hal yang benar-benar dilakukan aplikasi ini, tanpa klaim yang tidak bisa dibuktikan.
const fitur = [
  {
    title: "Harga dan fasilitas tercantum jelas",
    desc: "Setiap kamar menampilkan harga per bulan, ukuran, kamar mandi, fasilitas, dan sisa kamar sebelum kamu mendaftar.",
  },
  {
    title: "Daftar dari halaman kamar",
    desc: "Pilih kamar, buat akun, dan tagihan pertamamu langsung dibuat.",
  },
  {
    title: "Bayar lewat transfer",
    desc: "Transfer ke rekening pemilik, tandai sudah membayar, lalu pemilik mengonfirmasi pembayaranmu.",
  },
  {
    title: "Status tagihan di dashboard",
    desc: "Lihat status pembayaran, tanggal jatuh tempo, dan histori pesanan kapan saja dari akunmu.",
  },
];

export default function About() {
  return (
    <section id="about" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 md:px-6 md:py-24">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
        className="flex flex-col justify-between gap-3 md:flex-row md:items-end"
      >
        <h2 className="font-headline text-section max-w-lg">
          <span className="text-ink-11">Kenapa KosanKu?</span> Jelas dari pilih kamar sampai bayar.
        </h2>
        <p className="max-w-sm text-sm text-ink-11 max-md:text-[15px] md:text-right">
          Informasi kamar, tagihan, dan konfirmasi pembayaran ada di satu tempat.
        </p>
      </motion.div>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 md:mt-10">
        {fitur.map(({ title, desc }, index) => (
          <motion.li
            key={title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{
              duration: 0.5,
              delay: index * 0.1,
              ease: [0.23, 1, 0.32, 1],
            }}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className="surface-raised rounded-container p-6 transition-shadow"
          >
            <h3 className="text-title">{title}</h3>
            <p className="mt-1 max-w-md text-sm text-ink-11 max-md:text-[15px]">{desc}</p>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
