import { HandwritingTranscriptionTest } from "@/components/handwriting-transcription-test";

export default function HandwritingTestPage() {
  return <main className="transcription-page">
    <header className="page-header">
      <div>
        <p className="eyebrow">LANGKAH 0 · UJI AKURASI</p>
        <h1>Uji tulisan tangan</h1>
        <p className="muted">Coba dengan satu foto catatan kuliahmu yang nyata.</p>
      </div>
    </header>
    <div className="notice">
      Halaman uji ini tidak menyimpan foto atau transkripsi. Foto dikirim ke Gemini untuk dibaca, lalu hasilnya bisa kamu bandingkan dan koreksi di sini.
    </div>
    <HandwritingTranscriptionTest />
  </main>;
}
