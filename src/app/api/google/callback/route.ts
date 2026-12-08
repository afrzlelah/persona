import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { appUrl, verifyOAuthState } from "@/lib/oauth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const response = NextResponse.redirect(`${appUrl()}/settings`);
  const stateCookie = request.headers.get("cookie")?.split(";").map((item) => item.trim()).find((item) => item.startsWith("calendar_oauth_state="))?.slice("calendar_oauth_state=".length);
  try {
    const user = await requireAllowedUser();
    if (!verifyOAuthState(stateCookie ? decodeURIComponent(stateCookie) : undefined, url.searchParams.get("state"), user.id)) throw new Error("Permintaan Google tidak lolos pemeriksaan keamanan. Coba hubungkan ulang.");
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.has("error")) throw new Error("Google Calendar tidak memberikan izin.");
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${appUrl()}/api/google/callback`;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "", redirect_uri: redirectUri, grant_type: "authorization_code" }), cache: "no-store",
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || typeof tokens.access_token !== "string") throw new Error("Google gagal menukar kode OAuth.");
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || !profile.email || profile.email.toLowerCase() !== user.email?.toLowerCase()) throw new Error("Akun Google Calendar harus sama dengan akun login yang diizinkan.");
    const admin = createSupabaseAdminClient();
    const refreshToken = tokens.refresh_token as string | undefined;
    if (!refreshToken) {
      const { data } = await admin.from("google_credentials").select("refresh_token_encrypted").eq("user_id", user.id).maybeSingle();
      if (!data?.refresh_token_encrypted) throw new Error("Google tidak mengirim refresh token. Cabut akses aplikasi di Akun Google, lalu hubungkan ulang.");
      // When Google omits a refresh token, retain the existing encrypted token.
      const { error } = await admin.from("google_credentials").update({ google_email: profile.email, updated_at: new Date().toISOString() }).eq("user_id", user.id);
      if (error) throw error;
    } else {
      const { error } = await admin.from("google_credentials").upsert({ user_id: user.id, google_email: profile.email, refresh_token_encrypted: encryptSecret(refreshToken), updated_at: new Date().toISOString() });
      if (error) throw error;
    }
    const { error: settingsError } = await admin.from("settings").upsert({ user_id: user.id, google_calendar_email: profile.email, timezone: "Asia/Jakarta", updated_at: new Date().toISOString() });
    if (settingsError) throw settingsError;
    response.cookies.delete("calendar_oauth_state");
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Koneksi Google gagal.";
    response.headers.set("Location", `${appUrl()}/settings?error=${encodeURIComponent(message)}`);
    return response;
  }
}
