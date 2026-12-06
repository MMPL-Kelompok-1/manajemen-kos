"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Home, Info, Building2, Phone } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { scrollToTarget } from "@/components/providers/SmoothScrollProvider";

const NAV_ITEMS = [
  { id: "home", label: "Beranda", icon: Home },
  { id: "about", label: "Tentang", icon: Info },
  { id: "product", label: "Daftar kos", icon: Building2 },
  { id: "contact", label: "Kontak", icon: Phone },
] as const;

type SessionUser = { id: string; role: "client" | "owner" };

export default function Navbar() {
  const [activeId, setActiveId] = useState<string>("home");
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const { openModal } = useAuthModal();
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; user?: SessionUser | null } | null) => {
        if (data?.authenticated && data.user) {
          setSessionUser(data.user);
        } else {
          setSessionUser(null);
        }
      })
      .catch(() => {
        // Abaikan pembatalan atau gangguan jaringan sementara.
      });
    return () => controller.abort();
  }, []);

  // Deteksi section aktif saat di-scroll agar icon bottom bar ikut menyala
  useEffect(() => {
    const handleScroll = () => {
      if (window.location.pathname !== "/") return;

      const scrollPosition = window.scrollY + 150;
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPosition >= top && scrollPosition < top + height) {
            setActiveId(item.id);
            break;
          }
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = (e: MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    setActiveId(targetId);

    if (window.location.pathname === "/") {
      const target = document.getElementById(targetId);
      if (target) {
        scrollToTarget(target, { offset: targetId === "home" ? 0 : -80 });
      }
      window.history.pushState(null, "", `/#${targetId}`);
    } else {
      router.push(`/#${targetId}`);
    }
  };

  return (
    <>
      {/* TOP BAR (Desktop lengkap, Mobile hanya Logo & Auth) */}
      <header className="hairline-b sticky top-0 z-50 bg-ground/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 md:px-6">
          <Link href="/" className="font-headline text-[17px] text-ink-12">
            KosanKu
          </Link>

          {/* Navigasi Desktop */}
          <nav aria-label="Navigasi utama" className="hidden items-center gap-6 text-sm text-ink-11 md:flex">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleNavClick(e, item.id)}
                className={`transition-colors duration-150 hover:text-ink-12 ${
                  activeId === item.id ? "font-medium text-ink-12" : ""
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Aksi Kanan (Theme & Auth) */}
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {sessionUser ? (
              <Link
                href={sessionUser.role === "owner" ? "/admin/dashboard" : "/dashboard"}
                className="btn btn-primary btn-sm"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openModal("masuk")}
                  className="btn btn-ghost btn-sm"
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => openModal("daftar")}
                  className="btn btn-secondary btn-sm"
                >
                  Daftar
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* BOTTOM NAVIGATION BAR (Khusus Mobile < 768px) */}
      <nav
        aria-label="Navigasi bawah"
        className="hairline-t fixed inset-x-0 bottom-0 z-50 bg-ground/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid h-16 grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeId === item.id;

            return (
              <li key={item.id}>
                <Link
                  href={`/#${item.id}`}
                  onClick={(e) => handleNavClick(e, item.id)}
                  className={`relative flex h-full flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150 ${
                    isActive
                      ? "font-semibold text-ink-12"
                      : "text-ink-10 hover:text-ink-12"
                  }`}
                >
                  {/* Garis indikator aktif di atas tab (gaya Facebook) */}
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-10 rounded-full bg-ink-12" />
                  )}
                  <Icon size={20} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}