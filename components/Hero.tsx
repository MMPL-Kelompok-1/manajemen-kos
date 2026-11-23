"use client";

import { motion } from "motion/react";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { scrollToTarget } from "@/components/providers/SmoothScrollProvider";

export default function Hero() {
  const { openModal } = useAuthModal();

  const handleScrollToProduct = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    scrollToTarget("#product", { offset: -80 });
    window.history.pushState(null, "", "/#product");
  };

  return (
    <section id="home" className="mx-auto w-full max-w-7xl px-5 pt-6 md:px-6 md:pt-8">
      <div
        className="relative flex min-h-[calc(100svh-7rem)] items-end overflow-hidden rounded-feature bg-well bg-cover bg-center md:min-h-[560px] md:items-center"
        style={{ backgroundImage: "url('/images/hero.jpg')" }}
      >
        <div className="relative w-full p-3 md:p-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
            className="surface-overlay max-w-xl p-5 md:p-8"
          >
            <h1 className="font-headline text-display">
              <span className="text-ink-11">Temukan kos</span> yang pas untukmu
            </h1>
            <p className="mt-4 max-w-md text-sm text-ink-11 max-md:text-[15px]">
              Lihat harga dan fasilitas tiap kamar, daftar, lalu bayar lewat transfer dengan konfirmasi pemilik.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#product"
                onClick={handleScrollToProduct}
                className="btn btn-primary max-md:h-11 max-md:w-full"
              >
                Lihat kos
              </a>
              <button
                type="button"
                onClick={() => openModal("daftar")}
                className="btn btn-secondary max-md:h-11 max-md:w-full"
              >
                Daftar sekarang
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
