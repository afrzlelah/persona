"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Inbox, Settings, LogOut, Sparkles, BookOpen, Brain } from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";

const links = [
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Hari Ini", icon: CalendarDays },
  { href: "/notes", label: "Catatan", icon: BookOpen },
  { href: "/relearn", label: "Re-learn", icon: Brain },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export function AppShell({ children, email }: { children: React.ReactNode; email: string }) {
  const path = usePathname();
  const router = useRouter();
  async function signOut() {
    const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return <div className="app-frame">
    <aside className="sidebar">
      <Link className="brand" href="/inbox"><span className="brand-icon"><Sparkles size={18} /></span><span>ruang<span className="brand-light">rizal</span><small>ruang untuk hal penting</small></span></Link>
      <nav>{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${path === href || (href !== "/" && path.startsWith(`${href}/`)) ? "active" : ""}`}><Icon size={18} strokeWidth={1.8} />{label}</Link>)}</nav>
      <div className="sidebar-bottom"><div className="user-badge"><div className="avatar">R</div><div><strong>Rizal</strong><small>{email}</small></div></div><button className="icon-button logout" title="Keluar" onClick={signOut}><LogOut size={17} /></button></div>
    </aside>
    <main className="main-content">{children}</main>
    <nav className="mobile-nav">{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={path === href || (href !== "/" && path.startsWith(`${href}/`)) ? "active" : ""}><Icon size={20} /><span>{label}</span></Link>)}</nav>
  </div>;
}
