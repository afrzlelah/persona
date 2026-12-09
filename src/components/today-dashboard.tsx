"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, Clock3, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import type { TodayData, CalendarEventSummary, TodayDueCard } from "@/lib/today-types";

type Event = CalendarEventSummary;
type DueCard = TodayDueCard;
const OFFLINE_AGENDA_KEY = "ruang-rizal:last-agenda:v1";

const humanTime = (event: Event) =>
  event.start?.dateTime
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(event.start.dateTime))
    : "Seharian";

export function TodayDashboard({ initialData, initialError = "" }: { initialData?: TodayData; initialError?: string }) {
  const [data, setData] = useState<TodayData | undefined>(initialData);
  const [error, setError] = useState(initialError);

  const refresh = useCallback(() => {
    if (!navigator.onLine) return;
    void fetch("/api/today", { cache: "no-store" })
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok) throw new Error(result.error);
        setData(result);
        setError("");
        try {
          const compact = {
            savedAt: Date.now(),
            events: (result.events || []).map((e: Event) => ({ summary: e.summary, location: e.location, start: e.start, htmlLink: e.htmlLink })),
            deadlines: (result.deadlines || []).map((e: Event) => ({ summary: e.summary, start: e.start, htmlLink: e.htmlLink })),
          };
          localStorage.setItem(OFFLINE_AGENDA_KEY, JSON.stringify(compact));
        } catch { /* Private browsing or storage quota: online agenda still works. */ }
      })
      .catch((e) => setError(e.message || "Gagal memperbarui kalender."));
  }, []);

  useEffect(() => {
    if (!initialData) return;
    try {
      localStorage.setItem(OFFLINE_AGENDA_KEY, JSON.stringify({
        savedAt: Date.now(),
        events: initialData.events.map((e) => ({ summary: e.summary, location: e.location, start: e.start, htmlLink: e.htmlLink })),
        deadlines: initialData.deadlines.map((e) => ({ summary: e.summary, start: e.start, htmlLink: e.htmlLink })),
      }));
    } catch { /* Private browsing or storage quota: online agenda still works. */ }
  }, [initialData]);

  useEffect(() => {
    if (!initialData) refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => { window.removeEventListener("focus", onFocus); window.removeEventListener("online", onFocus); };
  }, [initialData, refresh]);

  const events = data?.events ?? [];
  const deadlines = data?.deadlines ?? [];
  const relearnDue = data?.relearnDue ?? [];
  const loading = !data && !error;

  return (
    <div className="bento-stack">
      <div className="bento-grid">
        <section className="bento-span-4 metric-bento-card" aria-label="Ringkasan agenda hari ini">
          <span className="eyebrow">AGENDA HARI INI</span>
          <div className="metric-bento-row">
            <strong className="metric-bento-value">{loading ? "—" : events.length}</strong>
            <span className="metric-pill">
              {loading ? "Memuat" : `${deadlines.length} deadline`}
            </span>
          </div>
          <p className="muted small">
            {loading
              ? "Membaca Google Calendar…"
              : relearnDue.length > 0
                ? `${relearnDue.length} pertanyaan Re-learn jatuh tempo`
                : "Semua agenda dari Google Calendar"}
          </p>
        </section>
      </div>

      {error && (
        <div className="notice error-notice" role="alert">
          {error}
        </div>
      )}

      {relearnDue.length > 0 && (
        <section className="content-card relearn-today">
          <div className="card-title-row">
            <div>
              <span className="small-icon green" aria-hidden="true">
                <Sparkles size={17} />
              </span>
              <h2>Re-learn jatuh tempo</h2>
            </div>
            <span className="count-pill">{relearnDue.length} pertanyaan</span>
          </div>
          <div className="event-list">
            {relearnDue.slice(0, 4).map((card) => (
              <div className="event-row" key={card.id}>
                <div className="event-time">
                  <strong>Hari ini</strong>
                </div>
                <div className="event-main">
                  <strong>{card.note?.title || "Catatan kuliah"}</strong>
                  <span className="event-sub">{card.note?.subject || "Pertanyaan inti"}</span>
                </div>
              </div>
            ))}
          </div>
          <Link className="outline-link" href="/relearn">
            Mulai sesi Re-learn
          </Link>
        </section>
      )}

      <div className="today-grid">
        <section className="content-card agenda-card">
          <div className="card-title-row">
            <div>
              <span className="small-icon purple" aria-hidden="true">
                <CalendarDays size={17} />
              </span>
              <h2>Agenda hari ini</h2>
            </div>
            <span className="count-pill">{events.length} agenda</span>
          </div>
          {loading ? (
            <p className="muted">Membaca Google Calendar…</p>
          ) : events.length ? (
            <div className="event-list">
              {events.map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <div className="empty-card">
              <div className="empty-illustration" aria-hidden="true">
                <span>☀</span>
              </div>
              <strong>Hari ini masih terbuka.</strong>
              <p>Semoga bisa dipakai untuk hal baik.</p>
            </div>
          )}
        </section>

        <section className="content-card deadline-card">
          <div className="card-title-row">
            <div>
              <span className="small-icon amber" aria-hidden="true">
                <Clock3 size={17} />
              </span>
              <h2>Deadline terdekat</h2>
            </div>
            <Sparkles size={16} className="faint-icon" aria-hidden="true" />
          </div>
          {loading ? (
            <p className="muted">Mencari tenggat…</p>
          ) : deadlines.length ? (
            <div className="event-list">
              {deadlines.slice(0, 5).map((event) => (
                <EventRow key={event.id} event={event} compact />
              ))}
            </div>
          ) : (
            <div className="deadline-empty">
              <span aria-hidden="true">✳</span>
              <p>Belum ada deadline dalam 90 hari ke depan.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function EventRow({ event, compact }: { event: Event; compact?: boolean }) {
  const date = event.start?.dateTime
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
      }).format(new Date(event.start.dateTime))
    : event.start?.date
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          day: "numeric",
          month: "short",
        }).format(new Date(`${event.start.date}T12:00:00+07:00`))
      : "";

  return (
    <a
      className={`event-row ${compact ? "compact" : ""}`}
      href={event.htmlLink || "#"}
      target="_blank"
      rel="noreferrer"
    >
      <div className="event-time">
        {compact && <span className="event-date">{date}</span>}
        <strong>{humanTime(event)}</strong>
      </div>
      <div className="event-main">
        <strong>{event.summary || "Tanpa judul"}</strong>
        {event.location && (
          <span className="event-sub">
            <MapPin size={12} aria-hidden="true" />
            {event.location}
          </span>
        )}
      </div>
      <ArrowUpRight size={14} className="event-arrow" aria-hidden="true" />
    </a>
  );
}
