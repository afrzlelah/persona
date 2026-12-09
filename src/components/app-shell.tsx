"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const links = [
  { href: "/inbox", label: "Inbox", icon: "inbox" },
  { href: "/today", label: "Hari Ini", icon: "calendar" },
  { href: "/finance", label: "Keuangan", icon: "wallet" },
  { href: "/notes", label: "Catatan", icon: "book" },
  { href: "/relearn", label: "Re-learn", icon: "brain" },
  { href: "/settings", label: "Pengaturan", icon: "settings" },
];

function AppIcon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, string> = {
    inbox: "M4 4h16v13H4z M4 12h4l2 3h4l2-3h4",
    calendar: "M7 2v4 M17 2v4 M3 9h18 M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z",
    wallet: "M3 6a2 2 0 0 1 2-2h14v16H5a2 2 0 0 1-2-2z M3 8h16 M15 13h4",
    book: "M4 4h6a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H4z M20 4h-4a3 3 0 0 0-3 3",
    brain: "M12 4a3 3 0 0 0-5-2 3 3 0 0 0-4 4 3 3 0 0 0 0 5 3 3 0 0 0 2 5 3 3 0 0 0 5 2z M12 4a3 3 0 0 1 5-2 3 3 0 0 1 4 4 3 3 0 0 1 0 5 3 3 0 0 1-2 5 3 3 0 0 1-5 2z M12 4v16",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 2.8-.2-.1a1.7 1.7 0 0 0-1.8.1l-.2.1h-3.2l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2.1-2.8-1.6.1-.2a1.7 1.7 0 0 0-.1-1.8l-.1-.2v-3.2l.2-.1a1.7 1.7 0 0 0 1-1.5l-.1-.2 1.6-2.8.2.1a1.7 1.7 0 0 0 1.8-.1l.2-.1h3.2l.1.2a1.7 1.7 0 0 0 1.5 1l.2-.1 2.8 1.6-.1.2a1.7 1.7 0 0 0 .1 1.8l.1.2v3.2z",
    sparkle: "m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z",
    logout: "M10 17l5-5-5-5 M15 12H3 M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.sparkle} /></svg>;
}

export function AppShell({ children, email }: { children: React.ReactNode; email: string }) {
  const path = usePathname();
  const router = useRouter();
  const likelyNext = path.startsWith("/today") ? "/inbox" : path.startsWith("/inbox") ? "/today" : null;

  async function signOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    try { localStorage.removeItem("ruang-rizal:last-agenda:v1"); } catch { /* Storage may be disabled. */ }
    router.replace("/login");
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
            <AppIcon name="sparkle" />
          </span>
          <span>
            ruang<span className="brand-light">rizal</span>
            <small>ruang untuk hal penting</small>
          </span>
        </Link>
        <nav aria-label="Navigasi utama">
          {links.map(({ href, label, icon }) => {
            const isActive = path === href || (href !== "/" && path.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                prefetch={href === likelyNext}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`nav-link ${isActive ? "active" : ""}`}
              >
              <AppIcon name={icon} />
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
            <AppIcon name="logout" size={17} />
          </button>
        </div>
      </aside>
      <main id="main-content" className="main-content" tabIndex={-1}>
        {children}
      </main>
      <nav className={`mobile-nav ${path.startsWith("/finance") ? "finance-nav" : ""}`} aria-label="Navigasi seluler">
        {links.map(({ href, label, icon }) => {
          const isActive = path === href || (href !== "/" && path.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              prefetch={href === likelyNext}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={isActive ? "active" : ""}
            >
              <AppIcon name={icon} size={20} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
