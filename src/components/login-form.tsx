"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { CalendarDays, ShieldCheck } from "lucide-react";

export function LoginForm({ error }: { error?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    error === "email_tidak_diizinkan"
      ? "Email Google ini belum masuk daftar izin."
      : error
        ? "Login Google belum berhasil. Coba lagi."
        : "",
  );

  async function login() {
    setBusy(true);
    setMessage("");
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/api/auth/callback` },
      });
      if (authError) throw authError;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Tidak dapat memulai login.");
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-bento">
        <section className="login-hero-tile">
          <div className="login-mark" aria-hidden="true">
            <CalendarDays size={24} />
          </div>
          <div>
            <p className="eyebrow">RUANG PRIBADI RIZAL</p>
            <h1>
              Semua yang penting,
              <br />
              <span>dalam satu tempat.</span>
            </h1>
            <p className="login-copy">
              Mulai dari pesan pengumuman. Kita rapikan jadwalnya bersama.
            </p>
          </div>
          <div className="login-footer">Satu langkah kecil untuk hari yang lebih tenang.</div>
        </section>

        <section className="login-card" aria-label="Masuk ke ruang pribadi">
          <button type="button" className="google-button" onClick={login} disabled={busy}>
            <GoogleMark />
            {busy ? "Membuka Google…" : "Lanjutkan dengan Google"}
          </button>
          {message && (
            <p className="form-error" role="alert">
              {message}
            </p>
          )}
          <div className="privacy-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Hanya akun yang masuk daftar izin yang bisa membuka aplikasi.</span>
          </div>
        </section>
      </div>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.48-4.7 7.18l7.2 5.59c4.2-3.88 6.62-9.6 6.62-17.24Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.2a23.93 23.93 0 0 0 0 21.58l7.98-6.2Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.2-5.59c-2 1.35-4.56 2.15-8.71 2.15-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.2C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}
