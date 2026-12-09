"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Inbox, Settings, LogOut, Sparkles, BookOpen, Brain, Wallet } from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";

const links = [
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Hari Ini", icon: CalendarDays },
  { href: "/finance", label: "Keuangan", icon: Wallet },
  { href: "/notes", label: "Catatan", icon: BookOpen },
  { href: "/relearn", label: "Re-learn", icon: Brain },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export function AppShell({ children, email }: { children: React.ReactNode; email: string }) {
  const path = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">
        Lompati ke konten utama
      </a>
      <aside className="sidebar">
        <Link className="brand" href="/inbox">
          <span className="brand-icon" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <span>
            ruang<span className="brand-light">rizal</span>
            <small>ruang untuk hal penting</small>
          </span>
        </Link>
        <nav aria-label="Navigasi utama">
          {links.map(({ href, label, icon: Icon }) => {
            const isActive = path === href || (href !== "/" && path.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`nav-link ${isActive ? "active" : ""}`}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-badge">
            <div className="avatar" aria-hidden="true">
              R
            </div>
            <div>
              <strong>Rizal</strong>
              <small>{email}</small>
            </div>
          </div>
          <button
            type="button"
            className="icon-button logout"
            title="Keluar"
            aria-label="Keluar"
            onClick={signOut}
          >
            <LogOut size={17} aria-hidden="true" />
          </button>
        </div>
      </aside>
      <main id="main-content" className="main-content" tabIndex={-1}>
        {children}
      </main>
      <nav className={`mobile-nav ${path.startsWith("/finance") ? "finance-nav" : ""}`} aria-label="Navigasi seluler">
        {links.map(({ href, label, icon: Icon }) => {
          const isActive = path === href || (href !== "/" && path.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={isActive ? "active" : ""}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
