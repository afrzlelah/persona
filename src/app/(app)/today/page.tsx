import { TodayDashboard } from "@/components/today-dashboard";
import { TodayDashboardSkeleton } from "@/components/today-dashboard-skeleton";
import { requireAllowedPage } from "@/lib/auth";
import { loadTodayData } from "@/lib/today-server";
import { Suspense } from "react";
import Link from "next/link";

const todayLabel = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric",
});

export default async function TodayPage() {
  const user = await requireAllowedPage();
  return <div className="bento-stack">
    <header className="bento-grid">
      <div className="bento-span-8 hero-bento-card">
        <div><p className="eyebrow">HARI INI</p><h1>Ruang untuk fokus.</h1><p className="muted">{todayLabel.format(new Date())}</p></div>
        <Link className="primary-button" href="/inbox">Tambah agenda <span aria-hidden="true">↗</span></Link>
      </div>
    </header>
    <Suspense fallback={<TodayDashboardSkeleton />}>
      <TodayContent userId={user.id} />
    </Suspense>
  </div>;
}

async function TodayContent({ userId }: { userId: string }) {
  try {
    return <TodayDashboard initialData={await loadTodayData(userId)} />;
  } catch (error) {
    return <TodayDashboard initialError={error instanceof Error ? error.message : "Agenda tidak dapat dibaca."} />;
  }
}
