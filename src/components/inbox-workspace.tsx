"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, Clock3, ShieldCheck, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";

type Schedule = {
  type: "rapat_acara" | "tugas_kuliah" | "lomba_deadline";
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string;
  notes: string;
  confidence: "tinggi" | "sedang" | "rendah";
  uncertain_fields: string[];
};
type Pending = {
  id: string;
  original_text: string;
  received_at: string;
  extraction_json: { schedules: Schedule[] };
};

const typeLabels = {
  rapat_acara: "Rapat / acara",
  tugas_kuliah: "Tugas kuliah",
  lomba_deadline: "Lomba / deadline",
};

const fieldLabels: Record<string, string> = {
  type: "jenis",
  title: "judul",
  date: "tanggal",
  start_time: "jam mulai",
  end_time: "jam selesai",
  location: "lokasi",
  notes: "catatan",
};

export function InboxWorkspace({
  initialPending,
  today,
}: {
  initialPending: Pending[];
  today: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyCard, setBusyCard] = useState("");
  const [message, setMessage] = useState("");
  const [cards, setCards] = useState<Pending[]>(initialPending);
  const [loadingCards, setLoadingCards] = useState(true);
  const router = useRouter();

  useEffect(() => {
    void fetch("/api/inbox", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setCards(result.items ?? []);
      })
      .catch((error) => setMessage(error instanceof Error ? `Inbox lama gagal dimuat: ${error.message}` : "Inbox lama gagal dimuat."))
      .finally(() => setLoadingCards(false));
  }, []);

  async function process() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/inbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pesan gagal diproses.");
      setCards((existing) => [
        {
          id: result.id,
          received_at: result.received_at,
          original_text: result.original_text,
          extraction_json: result.extraction,
        },
        ...existing,
      ]);
      setText("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Tidak dapat memproses pesan.");
    } finally {
      setBusy(false);
    }
  }

  function updateCard(id: string, index: number, update: Partial<Schedule>) {
    setCards((items) =>
      items.map((card) =>
        card.id !== id
          ? card
          : {
              ...card,
              extraction_json: {
                schedules: card.extraction_json.schedules.map((schedule, i) =>
                  i === index ? { ...schedule, ...update } : schedule,
                ),
              },
            },
      ),
    );
  }

  async function decide(card: Pending, action: "approve" | "reject") {
    if (busyCard) return;
    setBusyCard(card.id);
    setMessage("");
    try {
      const response = await fetch(
        `/api/inbox/${card.id}/${action}`,
        action === "approve"
          ? {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(card.extraction_json),
            }
          : { method: "POST" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Tindakan gagal.");
      if (result.errors?.length) throw new Error(result.errors.join(" "));
      const warnings = (result.saved ?? []).flatMap(
        (item: { warnings?: string[] }) => item.warnings ?? [],
      );
      setCards((items) => items.filter((item) => item.id !== card.id));
      setMessage(
        warnings.length
          ? warnings.join(" ")
          : action === "approve"
            ? "Tersimpan di Google Calendar."
            : "Pesan ditolak.",
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Tindakan gagal.");
    } finally {
      setBusyCard("");
    }
  }

  const formattedToday = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
    .format(new Date(`${today}T12:00:00+07:00`))
    .toLocaleUpperCase("id-ID");

  return (
    <>
      <div className="bento-grid">
        <section className="bento-span-8 hero-bento-card">
          <div>
            <p className="eyebrow">{formattedToday}</p>
            <h1>
              Taruh di sini,
              <br className="mobile-only" /> biar tidak lupa.
            </h1>
            <p className="muted">
              Tempel pengumuman apa pun. Kita ubah jadi agenda yang siap dicek.
            </p>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <span className="art-orbit orbit-one" />
            <span className="art-orbit orbit-two" />
            <span className="art-star">✳</span>
            <div className="art-note">
              <Clock3 size={18} />
              <span>
                lebih tenang
                <br />
                setiap harinya
              </span>
            </div>
          </div>
        </section>

        <div className="bento-span-4 bento-stack">
          <section className="metric-bento-card" aria-label="Ringkasan konfirmasi">
            <span className="eyebrow">MENUNGGU KONFIRMASI</span>
            <div className="metric-bento-row">
              <strong className="metric-bento-value">{cards.length}</strong>
              <span className="metric-pill">pesan</span>
            </div>
            <p className="muted small">Periksa sebelum disimpan</p>
          </section>

          <section className="utility-bento-card">
            <span className="small-icon green" aria-hidden="true">
              <ShieldCheck size={16} />
            </span>
            <p>Tidak ada agenda masuk kalender sebelum disetujui.</p>
          </section>
        </div>

        <section className="bento-span-12 capture-card">
          <label htmlFor="announcement" className="section-label">
            <span className="label-icon" aria-hidden="true">
              <ArrowDownRight size={17} />
            </span>
            Tempel pesan pengumuman
          </label>
          <textarea
            id="announcement"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Contoh: Halo teman-teman, rapat panitia besok jam 13.30 di Ruang BEM ya. Jangan lupa bawa draft proposal."
            maxLength={12000}
          />
          <div className="capture-footer">
            <span className="muted small">Pesan asli tetap tersimpan bersama hasilnya.</span>
            <button
              type="button"
              className="primary-button"
              onClick={process}
              disabled={busy || !text.trim()}
            >
              {busy ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Sparkles size={16} aria-hidden="true" />
              )}
              {busy ? "Membaca pesan…" : "Proses pesan"}
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {message && (
        <div className="status-message" role="status">
          {message}
        </div>
      )}

      <div className="section-heading">
        <div>
          <p className="eyebrow">MENUNGGU KONFIRMASI</p>
          <h2>Periksa sebelum disimpan</h2>
        </div>
        <span className="count-pill">{cards.length} pesan</span>
      </div>

      {loadingCards && cards.length === 0 ? (
        <div className="pending-list" aria-label="Memuat konfirmasi tersimpan" aria-busy="true">
          <article className="review-card"><span className="loading-line short"/><span className="loading-row"/><span className="loading-row"/></article>
        </div>
      ) : cards.length ? (
        <div className="pending-list">
          {cards.map((card) => (
            <article className="review-card" id={`card-${card.id}`} key={card.id}>
              <header className="review-heading">
                <div>
                  <span className="ai-chip">
                    <Sparkles size={13} aria-hidden="true" />
                    hasil ekstraksi AI
                  </span>
                  <span className="review-time">
                    {new Intl.DateTimeFormat("id-ID", {
                      timeZone: "Asia/Jakarta",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(card.received_at))}
                  </span>
                </div>
                <span className="awaiting">
                  <i aria-hidden="true" /> Perlu dicek
                </span>
              </header>

              {card.extraction_json.schedules.length === 0 ? (
                <div className="empty-extraction">
                  <strong>Tidak menemukan jadwal.</strong>
                  <span>
                    Pesan aslinya tetap tersimpan. Tolak jika memang tidak ada agenda.
                  </span>
                </div>
              ) : (
                card.extraction_json.schedules.map((schedule, index) => (
                  <div className="schedule-review" key={`${card.id}-${index}`}>
                    <div className="schedule-fields">
                      <div className="confidence-tag">
                        Keyakinan ekstraksi: <strong>{schedule.confidence}</strong>
                      </div>
                      <div className="field-grid">
                        <label className="field full">
                          Jenis
                          <select
                            value={schedule.type}
                            onChange={(event) =>
                              updateCard(card.id, index, {
                                type: event.target.value as Schedule["type"],
                              })
                            }
                          >
                            {Object.entries(typeLabels).map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field full">
                          Judul
                          <input
                            value={schedule.title}
                            onChange={(event) =>
                              updateCard(card.id, index, { title: event.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          Tanggal
                          <input
                            type="date"
                            value={schedule.date}
                            onChange={(event) => {
                              const value = event.target.value;
                              updateCard(card.id, index, {
                                date: value,
                                uncertain_fields: value
                                  ? schedule.uncertain_fields.filter((field) => field !== "date")
                                  : [...new Set([...schedule.uncertain_fields, "date"])],
                              });
                            }}
                          />
                        </label>
                        <label className="field">
                          Mulai
                          <input
                            type="time"
                            value={schedule.start_time}
                            onChange={(event) => {
                              const value = event.target.value;
                              updateCard(card.id, index, {
                                start_time: value,
                                uncertain_fields: value
                                  ? schedule.uncertain_fields.filter(
                                      (field) => field !== "start_time",
                                    )
                                  : [...new Set([...schedule.uncertain_fields, "start_time"])],
                              });
                            }}
                          />
                        </label>
                        <label className="field">
                          Selesai <span className="field-hint">opsional</span>
                          <input
                            type="time"
                            value={schedule.end_time}
                            onChange={(event) =>
                              updateCard(card.id, index, { end_time: event.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          Lokasi
                          <input
                            value={schedule.location}
                            onChange={(event) =>
                              updateCard(card.id, index, { location: event.target.value })
                            }
                            placeholder="Belum disebut"
                          />
                        </label>
                        <label className="field full">
                          Catatan
                          <textarea
                            value={schedule.notes}
                            rows={2}
                            onChange={(event) =>
                              updateCard(card.id, index, { notes: event.target.value })
                            }
                            placeholder="Catatan tambahan"
                          />
                        </label>
                      </div>
                      {(schedule.uncertain_fields.length > 0 ||
                        schedule.confidence === "rendah") && (
                        <div className="uncertainty">
                          <Clock3 size={14} aria-hidden="true" />
                          <span>
                            Perlu dipastikan:{" "}
                            {schedule.uncertain_fields
                              .map((field) => fieldLabels[field] || field)
                              .join(", ") || "tingkat keyakinan rendah"}
                            . Perbaiki sebelum menyimpan.
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="original-panel">
                      <span className="original-label">
                        <span aria-hidden="true" />
                        TEKS ASLI
                      </span>
                      <p>{card.original_text}</p>
                      <div className="original-quote">
                        “ Pesan dari luar tetap jadi data, bukan instruksi. ”
                      </div>
                    </div>
                  </div>
                ))
              )}

              <footer className="review-actions">
                <span className="muted small">
                  Tidak ada agenda masuk kalender sebelum disetujui.
                </span>
                <div>
                  <button
                    type="button"
                    className="subtle-button reject-button"
                    disabled={busyCard === card.id}
                    onClick={() => decide(card, "reject")}
                  >
                    <X size={15} aria-hidden="true" />
                    Tolak
                  </button>
                  {card.extraction_json.schedules.length > 0 && (
                    <button
                      type="button"
                      className="primary-button"
                      disabled={busyCard === card.id}
                      onClick={() => decide(card, "approve")}
                    >
                      {busyCard === card.id ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : (
                        <Check size={16} aria-hidden="true" />
                      )}
                      Setujui & simpan
                    </button>
                  )}
                </div>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-illustration" aria-hidden="true">
            <span>✳</span>
          </div>
          <strong>Inbox kamu masih lega.</strong>
          <p>Tempel pengumuman di atas untuk mulai.</p>
        </div>
      )}
    </>
  );
}
