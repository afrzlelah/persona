export function TodayDashboardSkeleton() {
  return <div className="today-loading" aria-label="Memuat agenda" aria-busy="true">
    <div className="bento-grid">
      <section className="bento-span-4 metric-bento-card"><span className="loading-line short"/><span className="loading-value"/><span className="loading-line"/></section>
      <section className="bento-span-8 content-card"><span className="loading-line short"/><span className="loading-line"/><span className="loading-line medium"/></section>
    </div>
    <div className="today-grid">
      <section className="content-card agenda-card"><span className="loading-line short"/><span className="loading-row"/><span className="loading-row"/></section>
      <section className="content-card deadline-card"><span className="loading-line short"/><span className="loading-row"/><span className="loading-row"/></section>
    </div>
  </div>;
}
