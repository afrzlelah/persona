"use client";

import { useEffect, useState } from "react";
import { Bell, CalendarDays, Check, Clock3, Plus, Trash2 } from "lucide-react";
import type { ReminderRules, ReminderRule } from "@/lib/calendar";

const labels = {
  rapat_acara: "Rapat dan acara",
  tugas_kuliah: "Tugas kuliah",
  lomba_deadline: "Lomba dan deadline besar",
};

const hints = {
  rapat_acara: "Pengingat untuk pertemuan dan agenda bersama.",
  tugas_kuliah: "Pengingat beberapa hari sebelum tugas dikumpulkan.",
  lomba_deadline: "Jaga tenggat penting tetap terlihat.",
};

const types = Object.keys(labels) as (keyof ReminderRules)[];

export function ReminderSettings({
  connected,
  googleEmail,
}: {
  connected: boolean;
  googleEmail?: string | null;
}) {
  const [rules, setRules] = useState<ReminderRules | null>(null);
  const [studyIntervals, setStudyIntervals] = useState<number[]>([1, 3, 7, 14, 30]);
  const [relearnTime, setRelearnTime] = useState("19:00");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void fetch("/api/settings/reminders")
      .then((r) => r.json())
      .then((data) => {
        setRules(data.rules);
        setStudyIntervals(data.studyIntervals ?? [1, 3, 7, 14, 30]);
        setRelearnTime(data.relearnTime ?? "19:00");
      })
      .catch(() => setMessage("Aturan belum dapat dimuat."));
  }, []);

  function update(type: keyof ReminderRules, index: number, value: Partial<ReminderRule>) {
    setRules((current) =>
      current
        ? {
            ...current,
            [type]: current[type].map((rule, i) => (i === index ? { ...rule, ...value } : rule)),
          }
        : current,
    );
  }

  async function save() {
    if (!rules) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/settings/reminders", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rules, studyIntervals, relearnTime }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan.");
      setMessage(
        result.warning
          ? `Pengaturan tersimpan. ${result.warning}`
          : "Aturan reminder tersimpan.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal menyimpan aturan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-stack">
      <section className="bento-span-7 content-card settings-card">
        <div className="card-title-row">
          <div>
            <span className="small-icon purple" aria-hidden="true">
              <CalendarDays size={17} />
            </span>
            <h2>Google Calendar</h2>
          </div>
          <span className={`connection-pill ${connected ? "connected" : "disconnected"}`}>
            <i aria-hidden="true" />
            {connected ? "Terhubung" : "Belum terhubung"}
          </span>
        </div>
        <p className="muted">
          Kalender utama akun Google menjadi tempat semua agenda dan notifikasi disimpan.
        </p>
        {connected ? (
          <div className="connected-row">
            <span className="google-avatar" aria-hidden="true">
              G
            </span>
            <div>
              <strong>{googleEmail || "Akun Google terhubung"}</strong>
              <small>Notifikasi mengikuti pengaturan Google Calendar di iPhone.</small>
            </div>
            <a className="outline-link" href="/api/google/connect">
              Hubungkan ulang
            </a>
          </div>
        ) : (
          <div className="connect-box">
            <div>
              <strong>Hubungkan kalender pribadi</strong>
              <p className="muted small">
                Berikan izin agar aplikasi dapat membuat agenda atas persetujuanmu.
              </p>
            </div>
            <a className="primary-button" href="/api/google/connect">
              <CalendarDays size={15} aria-hidden="true" />
              Hubungkan Google Calendar
            </a>
          </div>
        )}
      </section>

      <section className="bento-span-5 privacy-strip">
        <span className="small-icon green" aria-hidden="true">
          <Clock3 size={16} />
        </span>
        <p>
          <strong>Asia/Jakarta (WIB)</strong>
          <br />
          Tanggal seperti “besok” atau “Kamis depan” dihitung dari waktu WIB saat pesan diproses.
        </p>
      </section>

      <section className="bento-span-12 content-card settings-card">
        <div className="card-title-row">
          <div>
            <span className="small-icon amber" aria-hidden="true">
              <Bell size={17} />
            </span>
            <h2>Aturan pengingat</h2>
          </div>
        </div>
        <p className="muted">
          Waktu pengingat dihitung dalam WIB. Google Calendar menerima maksimum lima pengingat
          khusus per agenda.
        </p>
        {!rules ? (
          <p className="muted">Memuat aturan…</p>
        ) : (
          <div className="rules-grid">
            {types.map((type) => (
              <div className="rule-group" key={type}>
                <div className="rule-group-title">
                  <div>
                    <strong>{labels[type]}</strong>
                    <small>{hints[type]}</small>
                  </div>
                  <button
                    type="button"
                    className="small-add"
                    disabled={rules[type].length >= 5}
                    onClick={() =>
                      setRules({
                        ...rules,
                        [type]: [
                          ...rules[type],
                          { label: "Pengingat baru", daysBefore: 1, at: "08:00" },
                        ],
                      })
                    }
                  >
                    <Plus size={14} aria-hidden="true" />
                    Tambah
                  </button>
                </div>
                {rules[type].map((rule, index) => (
                  <div className="rule-row" key={`${type}-${index}`}>
                    <input
                      className="rule-label"
                      aria-label="Nama pengingat"
                      value={rule.label}
                      onChange={(e) => update(type, index, { label: e.target.value })}
                    />
                    {rule.minutesBefore !== undefined ? (
                      <>
                        <span className="rule-before">Menit sebelum</span>
                        <input
                          type="number"
                          min="0"
                          max="40320"
                          aria-label="Menit sebelum"
                          value={rule.minutesBefore}
                          onChange={(e) =>
                            update(type, index, { minutesBefore: Number(e.target.value) })
                          }
                        />
                        <span className="muted small">menit</span>
                      </>
                    ) : (
                      <>
                        <span className="rule-before">H−</span>
                        <input
                          type="number"
                          min="0"
                          max="28"
                          aria-label="Hari sebelum"
                          value={rule.daysBefore ?? 0}
                          onChange={(e) =>
                            update(type, index, { daysBefore: Number(e.target.value) })
                          }
                        />
                        <span className="rule-before">pada</span>
                        <input
                          type="time"
                          aria-label="Jam pengingat"
                          value={rule.at || "08:00"}
                          onChange={(e) => update(type, index, { at: e.target.value })}
                        />
                      </>
                    )}
                    <button
                      type="button"
                      className="delete-rule"
                      aria-label="Hapus aturan"
                      onClick={() =>
                        setRules({
                          ...rules,
                          [type]: rules[type].filter((_, i) => i !== index),
                        })
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="settings-save">
          <span className="muted small" role="status">
            {message || "Perubahan berlaku untuk agenda yang disetujui setelah ini."}
          </span>
          <button
            type="button"
            className="primary-button"
            disabled={!rules || busy}
            onClick={save}
          >
            {busy ? (
              <span className="spinner" aria-hidden="true" />
            ) : (
              <Check size={16} aria-hidden="true" />
            )}
            Simpan aturan
          </button>
        </div>
      </section>

      <section className="bento-span-12 content-card settings-card relearn-settings">
        <div className="card-title-row">
          <div>
            <span className="small-icon green" aria-hidden="true">
              <Clock3 size={17} />
            </span>
            <h2>Re-learn</h2>
          </div>
        </div>
        <p className="muted">
          Tiap pertanyaan yang kamu buat masuk ke jenjang ini. Google Calendar berisi satu event
          Re-learn per hari, diperbarui saat jumlah kartu jatuh tempo berubah.
        </p>
        <label className="field relearn-time-field">
          Jam pengingat harian (WIB)
          <input
            type="time"
            value={relearnTime}
            onChange={(e) => setRelearnTime(e.target.value)}
          />
        </label>
        <div className="interval-fields">
          <span className="section-label">Ulangi setelah (hari)</span>
          {studyIntervals.map((days, index) => (
            <label className="field" key={index}>
              Tahap {index + 1}
              <input
                type="number"
                min="1"
                max="365"
                value={days}
                onChange={(e) =>
                  setStudyIntervals(
                    studyIntervals.map((value, i) => (i === index ? Number(e.target.value) : value)),
                  )
                }
              />
            </label>
          ))}
          <button
            type="button"
            className="small-add"
            disabled={studyIntervals.length >= 12}
            onClick={() =>
              setStudyIntervals([...studyIntervals, studyIntervals[studyIntervals.length - 1] + 7])
            }
          >
            <Plus size={14} aria-hidden="true" />
            Tambah tahap
          </button>
          {studyIntervals.length > 1 && (
            <button
              type="button"
              className="delete-rule"
              aria-label="Hapus tahap terakhir"
              onClick={() => setStudyIntervals(studyIntervals.slice(0, -1))}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
