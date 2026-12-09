"use client";

import { useEffect, useState } from "react";
import { ImagePlus, LoaderCircle, ScanText } from "lucide-react";

async function compressPhoto(file: File) {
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
  throw new Error("Foto masih terlalu besar setelah dikompres. Coba crop bagian catatan.");
}

export function HandwritingTranscriptionTest() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [transcription, setTranscription] = useState("");
  const [corrections, setCorrections] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  function choosePhoto(next: File | undefined) {
    if (!next) return;
    setFile(next);
    setPreview(URL.createObjectURL(next));
    setTranscription("");
    setCorrections("");
    setError("");
  }

  async function transcribe() {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const compressed = await compressPhoto(file);
      const form = new FormData();
      form.append("image", compressed, "catatan-uji.jpg");
      const response = await fetch("/api/handwriting-test", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Foto gagal ditranskripsikan.");
      setTranscription(result.transcription);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Foto gagal ditranskripsikan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="content-card transcription-upload">
        <label className="section-label" htmlFor="handwriting-photo">
          <span className="label-icon" aria-hidden="true">
            <ImagePlus size={15} />
          </span>
          Foto catatan tulisan tangan
        </label>
        <input
          id="handwriting-photo"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => choosePhoto(event.target.files?.[0])}
        />
        <p className="muted small">
          Ambil foto tegak lurus, terang, dan fokus. Foto asli hanya ditampilkan di halaman ini;
          yang dikirim ke Gemini adalah salinan JPEG terkompresi.
        </p>
        <button
          type="button"
          className="primary-button"
          onClick={transcribe}
          disabled={!file || busy}
        >
          {busy ? (
            <LoaderCircle className="spin-icon" size={15} aria-hidden="true" />
          ) : (
            <ScanText size={15} aria-hidden="true" />
          )}
          {busy ? "Mentranskripsikan…" : "Transkripsikan dengan AI"}
        </button>
        {error && (
          <p className="notice error-notice" role="alert">
            {error}
          </p>
        )}
      </section>

      {(preview || transcription) && (
        <div className="transcription-test-grid">
          <section className="content-card transcription-panel">
            <div className="card-title-row">
              <h2>Foto asli</h2>
            </div>
            {preview && (
              <img
                className="handwriting-preview"
                src={preview}
                alt="Foto catatan tulisan tangan yang dipilih"
              />
            )}
          </section>
          <section className="content-card transcription-panel">
            <div className="card-title-row">
              <h2>Hasil transkripsi</h2>
            </div>
            <textarea
              className="transcription-output"
              value={transcription}
              onChange={(event) => setTranscription(event.target.value)}
              placeholder="Hasil AI akan tampil di sini. Bagian yang tidak terbaca seharusnya ditandai [?]."
              aria-label="Transkripsi AI yang bisa diedit"
            />
          </section>
        </div>
      )}

      {transcription && (
        <section className="content-card transcription-feedback">
          <label className="field" htmlFor="transcription-corrections">
            Bagian yang salah dibaca (catat untuk laporan uji)
            <textarea
              id="transcription-corrections"
              value={corrections}
              onChange={(event) => setCorrections(event.target.value)}
              placeholder="Contoh: kata 'integral' terbaca 'internal'; rumus baris 4 kehilangan tanda minus."
            />
          </label>
          <p className="muted small">
            Koreksi ini tidak dikirim ke AI atau disimpan. Setelah membandingkan, kirimkan hasil
            salah-baca kepadaku agar kita putuskan apakah fitur ini layak dilanjutkan.
          </p>
        </section>
      )}
    </>
  );
}
