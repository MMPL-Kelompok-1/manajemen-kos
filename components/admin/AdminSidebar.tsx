"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/auth/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";
import type { NavItem } from "@/components/layout/AppShell";

interface AdminSidebarProps {
  navItems: NavItem[];
  title?: string;
  children: React.ReactNode;
}

const DESKTOP = "(min-width: 64rem)"; // lg breakpoint

export default function AdminSidebar({
  navItems,
  title = "Dashboard Admin",
  children,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Sync responsive state on resize
    const mq = window.matchMedia(DESKTOP);
    const onChange = () => {
      if (mq.matches) {
        setIsMobileOpen(false);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function toggleSidebar() {
    if (window.matchMedia(DESKTOP).matches) {
      setIsOpen((prev) => !prev);
    } else {
      setIsMobileOpen((prev) => !prev);
    }
  }

  return (
    <div className="relative flex min-h-dvh w-full bg-ground text-ink-12">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-40 lg:hidden"
          style={{ background: "var(--backdrop)" }}
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar - Desktop: collapsible (w-64 / w-16); Mobile: slide over drawer */}
      <aside
        ref={asideRef}
        aria-label="Sidebar Menu"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col hairline-r bg-ground transition-[width,transform] duration-200 ease-[var(--ease-drawer)] max-lg:bg-panel max-lg:shadow-[var(--shadow-panel)] lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${isOpen ? "w-64" : "lg:w-16 w-64"}`}
      >
        {/* Header / Logo */}
        <div className="flex h-14 shrink-0 items-center hairline-b px-4">
          <Link
            href="/"
            onClick={() => setIsMobileOpen(false)}
            className="flex items-center gap-2.5 font-headline text-[17px] text-ink-12"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              K
            </span>
            <span
              className={`font-semibold whitespace-nowrap transition-opacity duration-150 ${
                !isOpen ? "lg:hidden" : ""
              }`}
            >
              KosanKu
            </span>
          </Link>
        </div>

        {/* Navigation list */}
        <nav aria-label="Navigasi Admin" className="flex-1 overflow-y-auto p-2">
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (pathname.startsWith(`${item.href}/`) && item.href !== "/admin");

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setIsMobileOpen(false)}
                    title={item.label}
                    className={`flex items-center gap-3 rounded-control px-3 py-2 text-sm transition-colors duration-150 ${
                      !isOpen ? "lg:justify-center lg:px-2" : ""
                    } ${
                      isActive
                        ? "bg-ink-4 text-ink-12 font-semibold"
                        : "text-ink-11 hover:bg-ink-3 hover:text-ink-12"
                    }`}
                  >
                    <span className="size-5 shrink-0 [&>svg]:size-5 flex items-center justify-center">
                      {item.icon}
                    </span>
                    <span
                      className={`truncate whitespace-nowrap ${
                        !isOpen ? "lg:hidden" : ""
                      }`}
                    >
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header / Navbar */}
        <header className="hairline-b sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 bg-ground/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              className="btn btn-ghost btn-icon -ml-2 shrink-0"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="2"
                fill="none"
                stroke="currentColor"
                className="size-4"
              >
                <path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z" />
                <path d="M9 4v16" />
                <path d="M14 10l2 2l-2 2" />
              </svg>
            </button>
            <p className="truncate text-sm font-semibold text-ink-12">{title}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <LogoutButton key={pathname} redirectTo="/" />
          </div>
        </header>

        {/* Page Content */}
        <main id="konten" tabIndex={-1} className="flex-1 outline-none p-4 md:p-6 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
