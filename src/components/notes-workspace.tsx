"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  LoaderCircle,
  Plus,
  ScanText,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";

type Question = { id?: string; question: string; origin: "self" | "ai" };
type NoteRecord = {
  id: string;
  title: string;
  subject: string;
  note_date: string;
  transcriptionPreview: string;
  recall_card?: { id: string; next_due: string; stage: number }[];
};

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

async function makeTranscriptionImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Foto tidak dapat diproses di browser ini.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.72, 0.62]) {
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Foto gagal dikompres."))),
        "image/jpeg",
        quality,
      ),
    );
    if (blob.size <= 2_500_000) return blob;
  }
  throw new Error("Foto masih terlalu besar setelah dikompres.");
}

export function NotesList() {
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: "30", offset: "0" });
      if (query.trim()) params.set("q", query.trim());
      void fetch(`/api/notes?${params}`)
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error);
          if (!cancelled) { setNotes(d.notes); setHasMore(d.hasMore); setNextOffset(d.nextOffset); }
        })
        .catch((e) => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setBusy(false); });
    }, 220);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: "30", offset: String(nextOffset) });
      if (query.trim()) params.set("q", query.trim());
      const response = await fetch(`/api/notes?${params}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setNotes((current) => [...current, ...result.notes]);
      setHasMore(result.hasMore);
      setNextOffset(result.nextOffset);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Catatan tambahan gagal dimuat."); }
    finally { setLoadingMore(false); }
  }

  const totalQuestions = notes.reduce(
    (sum, note) => sum + (note.recall_card?.length || 0),
    0,
  );

  return (
    <div className="bento-stack">
      <div className="bento-grid">
        <header className="bento-span-8 hero-bento-card">
          <div>
            <p className="eyebrow">CATATAN BELAJAR</p>
            <h1>Yang ingin kamu ingat.</h1>
            <p className="muted">Simpan materi dan buat pertanyaan inti untuk diulang.</p>
          </div>
          <Link className="primary-button" href="/notes/new">
            <Plus size={16} aria-hidden="true" />
            Catatan baru
          </Link>
        </header>

        <section className="bento-span-4 metric-bento-card" aria-label="Ringkasan catatan">
          <span className="eyebrow">KOLEKSI MATERI</span>
          <div className="metric-bento-row">
            <strong className="metric-bento-value">{busy ? "—" : notes.length}</strong>
            <span className="metric-pill">{busy ? "Memuat" : `${totalQuestions} pertanyaan`}</span>
          </div>
          <p className="muted small">Catatan kuliah dengan kartu Re-learn aktif</p>
        </section>
      </div>

      <label className="notes-search">
        <Search size={17} aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => {
            setBusy(true);
            setQuery(e.target.value);
            setError("");
          }}
          placeholder="Cari judul, mata kuliah, atau isi catatan…"
        />
      </label>

      {error && (
        <div className="notice error-notice" role="alert">
          {error}
        </div>
      )}

      {busy ? (
        <p className="muted">Memuat catatan…</p>
      ) : notes.length ? (
        <div className="note-list">
          {notes.map((note) => (
            <Link className="content-card note-list-card" href={`/notes/${note.id}`} key={note.id}>
              <div className="note-list-top">
                <span className="small-icon purple" aria-hidden="true">
                  <BookOpen size={17} />
                </span>
                <span className="note-date-label">
                  {new Intl.DateTimeFormat("id-ID", {
                    timeZone: "Asia/Jakarta",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(new Date(`${note.note_date}T12:00:00+07:00`))}
                </span>
              </div>
              <h2>{note.title}</h2>
              <p>{note.subject || "Tanpa mata kuliah"}</p>
              <div className="note-list-bottom">
                <span>{note.recall_card?.length || 0} pertanyaan inti</span>
                <span>{note.transcriptionPreview || "Belum ada transkripsi"}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <section className="content-card empty-card">
          <span className="empty-illustration" aria-hidden="true">
            <BookOpen />
          </span>
          <strong>Belum ada catatan</strong>
          <p>Tambahkan foto materi atau ketik catatanmu.</p>
          <Link className="outline-link" href="/notes/new">
            Tambah catatan
          </Link>
        </section>
      )}
      {!busy && hasMore && <button className="outline-link" type="button" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Memuat…" : "Muat catatan berikutnya"}</button>}
    </div>
  );
}

export function NoteEditor({ noteId }: { noteId?: string }) {
  const router = useRouter();
  const editing = Boolean(noteId);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [noteDate, setNoteDate] = useState(today());
  const [transcription, setTranscription] = useState("");
  const [questions, setQuestions] = useState<Question[]>([{ question: "", origin: "self" }]);
  const [proposals, setProposals] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [originalPath, setOriginalPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!noteId) return;
    void fetch(`/api/notes/${noteId}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        const n = d.note;
        setTitle(n.title);
        setSubject(n.subject || "");
        setNoteDate(n.note_date);
        setTranscription(n.transcription || "");
        setOriginalPath(n.original_path);
        setImageUrl(d.imageUrl || "");
        setQuestions(
          (n.recall_card || []).map((c: Question) => ({
            id: c.id,
            question: c.question,
            origin: c.origin,
          })),
        );
      })
      .catch((e) => setError(e.message));
  }, [noteId]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function transcribe() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const blob = await makeTranscriptionImage(file);
      const form = new FormData();
      form.append("image", blob, "catatan.jpg");
      const r = await fetch("/api/notes/transcribe", { method: "POST", body: form });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setTranscription(d.transcription);
      setMessage("Transkripsi siap diperiksa dan diedit.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transkripsi gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function suggest() {
    if (transcription.trim().length < 20) {
      setError("Isi atau transkripsikan catatan dulu agar AI dapat mengusulkan pertanyaan.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/notes/suggest-questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcription }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setProposals(d.questions);
      setMessage("Pilih pertanyaan yang ingin kamu pakai.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Usulan gagal dibuat.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!title.trim()) {
      setError("Isi judul catatan.");
      return;
    }
    const valid = questions.filter((q) => q.question.trim());
    if (valid.length < 1 || valid.length > 3) {
      setError("Isi 1 sampai 3 pertanyaan inti.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let path = originalPath;
      if (file && !path) {
        const supported: Record<string, string> = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
          "image/heic": "heic",
          "image/heif": "heif",
        };
        const ext = supported[file.type];
        if (!ext) throw new Error("Format foto ini belum didukung.");
        const uploadInfo = await fetch("/api/notes/upload-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mimeType: file.type, extension: ext }),
        }).then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error);
          return d;
        });
        const { createBrowserClient } = await import("@supabase/ssr");
        const supabase = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        );
        const { error: uploadError } = await supabase.storage
          .from("study-notes")
          .uploadToSignedUrl(uploadInfo.path, uploadInfo.token, file, {
            contentType: file.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        path = uploadInfo.path;
      }
      const body = {
        title,
        subject,
        noteDate,
        transcription,
        questions: valid,
        ...(editing ? {} : { originalPath: path }),
      };
      const response = await fetch(editing ? `/api/notes/${noteId}` : "/api/notes", {
        method: editing ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const destination = editing ? `/notes/${noteId}` : `/notes/${data.id}`;
      router.push(
        data.calendarWarning
          ? `${destination}?warning=${encodeURIComponent(data.calendarWarning)}`
          : destination,
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Catatan gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  const chosenCount = questions.filter((q) => q.question.trim()).length;

  return (
    <>
      <header className="page-header">
        <div>
          <Link className="back-link" href={editing && noteId ? `/notes/${noteId}` : "/notes"}>
            <ArrowLeft size={15} aria-hidden="true" />
            Kembali
          </Link>
          <p className="eyebrow">{editing ? "EDIT CATATAN" : "CATATAN BARU"}</p>
          <h1>{editing ? "Rapikan catatanmu." : "Simpan yang penting."}</h1>
        </div>
      </header>

      {error && (
        <div className="notice error-notice" role="alert">
          {error}
        </div>
      )}

      <div className="note-editor-grid">
        <section className="content-card note-source">
          <h2>Materi</h2>
          <label className="field">
            Judul catatan
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Integral substitusi"
            />
          </label>
          <div className="field-grid note-meta">
            <label className="field">
              Mata kuliah atau topik
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Kalkulus II"
              />
            </label>
            <label className="field">
              Tanggal catatan
              <input
                type="date"
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
              />
            </label>
          </div>
          <label className="field photo-picker">
            <span>
              <Camera size={16} aria-hidden="true" />
              Foto catatan kertas (opsional)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              capture="environment"
              disabled={editing && Boolean(originalPath)}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setFile(f);
                  setPreview(URL.createObjectURL(f));
                  setImageUrl("");
                  setOriginalPath(null);
                }
              }}
            />
          </label>
          {preview || imageUrl ? (
            <img className="note-photo-preview" src={preview || imageUrl} alt="Foto asli catatan" />
          ) : null}
          {file && (
            <button type="button" className="outline-link" disabled={busy} onClick={transcribe}>
              {busy ? (
                <LoaderCircle size={15} className="spin-icon" aria-hidden="true" />
              ) : (
                <ScanText size={15} aria-hidden="true" />
              )}
              Transkripsikan foto
            </button>
          )}
          <p className="muted small">
            Foto asli disimpan privat. Kamu tetap bisa menyunting transkrip; foto sumber tidak
            dihapus otomatis.
          </p>
          <label className="field">
            Transkripsi / isi catatan
            <textarea
              className="note-transcription"
              value={transcription}
              onChange={(e) => setTranscription(e.target.value)}
              placeholder="Ketik catatan, atau transkripsikan foto…"
            />
          </label>
        </section>

        <section className="content-card questions-panel">
          <div className="card-title-row">
            <div>
              <span className="small-icon amber" aria-hidden="true">
                <Sparkles size={17} />
              </span>
              <h2>Pertanyaan inti</h2>
            </div>
            <span className="count-pill">{chosenCount}/3</span>
          </div>
          <p className="muted small">Buat 1 sampai 3 pertanyaan yang bisa dijawab dari catatan ini.</p>
          <button
            type="button"
            className="outline-link"
            disabled={busy || !transcription.trim()}
            onClick={suggest}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin-icon" aria-hidden="true" />
            ) : (
              <Sparkles size={15} aria-hidden="true" />
            )}
            Minta usulan AI
          </button>

          {proposals.length > 0 && (
            <div className="question-proposals">
              <strong>Usulan AI — pilih yang kamu mau</strong>
              {proposals.map((q, i) => (
                <div key={`${q}-${i}`} className="proposal-row">
                  <span>{q}</span>
                  <button
                    type="button"
                    className="small-add"
                    disabled={chosenCount >= 3 || questions.some((x) => x.question === q)}
                    onClick={() =>
                      setQuestions([
                        ...questions.filter((x) => x.question.trim()),
                        { question: q, origin: "ai" },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" />
                    Pakai
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="question-list">
            {questions.map((q, i) => (
              <div className="question-item" key={q.id || i}>
                <label className="field">
                  <span>
                    Pertanyaan {i + 1}
                    {q.origin === "ai" && <span className="ai-question-chip">Usulan AI</span>}
                  </span>
                  <textarea
                    value={q.question}
                    onChange={(e) =>
                      setQuestions(
                        questions.map((item, index) =>
                          index === i ? { ...item, question: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Apa konsep utama yang perlu diingat?"
                  />
                </label>
                <button
                  type="button"
                  className="delete-rule"
                  aria-label="Hapus pertanyaan"
                  onClick={() => setQuestions(questions.filter((_, index) => index !== i))}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="small-add"
            disabled={questions.length >= 3}
            onClick={() => setQuestions([...questions, { question: "", origin: "self" }])}
          >
            <Plus size={14} aria-hidden="true" />
            Tambah pertanyaan sendiri
          </button>

          <button type="button" className="primary-button save-note" disabled={busy} onClick={save}>
            {busy ? (
              <LoaderCircle size={15} className="spin-icon" aria-hidden="true" />
            ) : (
              <Check size={15} aria-hidden="true" />
            )}
            Simpan catatan
          </button>

          {message && (
            <p className="muted small" role="status">
              {message}
            </p>
          )}
        </section>
      </div>
    </>
  );
}

export function RelearnSession() {
  const [cards, setCards] = useState<any[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);

  async function load() {
    const r = await fetch("/api/relearn/due");
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    setCards(d.cards);
  }

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const card = cards[index];

  async function review(result: "remembered" | "forgot") {
    if (!card) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/relearn/${card.id}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ result }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setDone(done + 1);
      const remaining = cards.filter((_: any, i: number) => i !== index);
      setCards(remaining);
      setIndex(Math.min(index, remaining.length - 1));
      setRevealed(false);
      if (d.calendarWarning) {
        setError(`Jawaban tersimpan; kalender belum tersinkron: ${d.calendarWarning}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Jawaban belum tersimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bento-stack">
      <div className="bento-grid">
        <header className="bento-span-8 hero-bento-card">
          <div>
            <p className="eyebrow">SESI RE-LEARN</p>
            <h1>Satu pertanyaan sekali.</h1>
            <p className="muted">Ingat dulu di kepala, lalu lihat catatan untuk memeriksa.</p>
          </div>
        </header>

        <section className="bento-span-4 metric-bento-card" aria-label="Kemajuan sesi">
          <span className="eyebrow">JATUH TEMPO</span>
          <div className="metric-bento-row">
            <strong className="metric-bento-value">{cards.length}</strong>
            <span className="metric-pill">{done} selesai</span>
          </div>
          <p className="muted small">Kartu siap ditinjau pada sesi ini</p>
        </section>
      </div>

      {error && (
        <div className="notice error-notice" role="alert">
          {error}
        </div>
      )}

      {card ? (
        <section className="content-card relearn-card">
          <div className="relearn-progress">
            <span>
              {index + 1} dari {cards.length} tersisa
            </span>
            <span className="count-pill">Tahap {card.stage}</span>
          </div>
          <p className="eyebrow">{card.note?.subject || "CATATAN"}</p>
          <h2>{card.question}</h2>
          <p className="muted">Catatan: {card.note?.title}</p>
          {revealed ? (
            <div className="relearn-answer">
              <strong>Bagian catatan untuk diperiksa</strong>
              <p>{card.note?.transcription || "Catatan ini belum memiliki transkripsi."}</p>
              <div>
                <button
                  type="button"
                  className="subtle-button"
                  disabled={busy}
                  onClick={() => review("forgot")}
                >
                  Lupa
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => review("remembered")}
                >
                  <Check size={15} aria-hidden="true" />
                  Ingat
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="primary-button" onClick={() => setRevealed(true)}>
              Lihat catatan
            </button>
          )}
        </section>
      ) : (
        <section className="content-card empty-card">
          <span className="empty-illustration" aria-hidden="true">
            <BookOpen />
          </span>
          <strong>{done ? "Sesi selesai." : "Belum ada pertanyaan jatuh tempo."}</strong>
          <p>
            {done
              ? `${done} pertanyaan sudah ditinjau.`
              : "Pertanyaan akan muncul sesuai jenjang pengulangan di Pengaturan."}
          </p>
          <Link className="outline-link" href="/notes">
            Lihat catatan
          </Link>
        </section>
      )}
    </div>
  );
}

export function NoteDetail({ noteId }: { noteId: string }) {
  const searchParams = useSearchParams();
  const [retrying, setRetrying] = useState(false);
  const [syncResult, setSyncResult] = useState("");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch(`/api/notes/${noteId}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setData(d);
      })
      .catch((e) => setError(e.message));
  }, [noteId]);

  async function retryCalendarSync() {
    setRetrying(true);
    setSyncResult("");
    try {
      const response = await fetch("/api/relearn/sync", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setSyncResult("Sinkronisasi selesai. Event Re-learn sudah diperbarui di Google Calendar.");
    } catch (cause) {
      setSyncResult(cause instanceof Error ? cause.message : "Sinkronisasi masih gagal.");
    } finally {
      setRetrying(false);
    }
  }

  if (error) {
    return (
      <div className="notice error-notice" role="alert">
        {error}
      </div>
    );
  }
  if (!data) return <p className="muted">Membuka catatan…</p>;

  const note = data.note;

  return (
    <>
      <header className="page-header">
        <div>
          <Link className="back-link" href="/notes">
            <ArrowLeft size={15} aria-hidden="true" />
            Semua catatan
          </Link>
          <p className="eyebrow">{note.subject || "CATATAN BELAJAR"}</p>
          <h1>{note.title}</h1>
          <p className="muted">
            {new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date(`${note.note_date}T12:00:00+07:00`))}
          </p>
        </div>
        <Link className="outline-link" href={`/notes/${note.id}/edit`}>
          Edit catatan
        </Link>
      </header>

      {searchParams.get("warning") && (
        <div className="notice error-notice" role="alert">
          Catatan sudah tersimpan, tetapi kalender Re-learn belum tersinkron:{" "}
          {searchParams.get("warning")}
          <div className="sync-retry-row">
            <button
              type="button"
              className="outline-link"
              onClick={retryCalendarSync}
              disabled={retrying}
            >
              {retrying ? (
                <LoaderCircle size={14} className="spin-icon" aria-hidden="true" />
              ) : (
                <Check size={14} aria-hidden="true" />
              )}
              Coba sinkronkan ulang
            </button>
            {syncResult && <span role="status">{syncResult}</span>}
          </div>
        </div>
      )}

      <div className="note-detail-grid">
        {data.imageUrl && (
          <section className="content-card">
            <h2>Foto asli</h2>
            <img className="note-photo-preview" src={data.imageUrl} alt="Foto asli catatan" />
          </section>
        )}
        <section className="content-card">
          <h2>Isi catatan</h2>
          <pre className="note-detail-transcription">
            {note.transcription || "Belum ada isi catatan."}
          </pre>
        </section>
      </div>

      <section className="content-card detail-questions">
        <div className="card-title-row">
          <h2>Pertanyaan inti</h2>
          <span className="count-pill">{note.recall_card?.length || 0}</span>
        </div>
        {note.recall_card?.map((card: any) => (
          <div className="detail-question" key={card.id}>
            <strong>{card.question}</strong>
            <span>
              Tahap {card.stage} · berikutnya{" "}
              {new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                day: "numeric",
                month: "short",
                year: "numeric",
              }).format(new Date(`${card.next_due}T12:00:00+07:00`))}
            </span>
          </div>
        ))}
      </section>
    </>
  );
}
