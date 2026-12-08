import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { appUrl, oauthState } from "@/lib/oauth";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return NextResponse.redirect(`${appUrl()}/settings?error=google_config`);
    const { state, cookie } = oauthState(user.id);
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${appUrl()}/api/google/callback`;
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email https://www.googleapis.com/auth/calendar",
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    }).toString();
    const response = NextResponse.redirect(url);
    response.cookies.set("calendar_oauth_state", cookie, { httpOnly: true, secure: appUrl().startsWith("https:"), sameSite: "lax", path: "/api/google/callback", maxAge: 600 });
    return response;
  } catch {
    return NextResponse.redirect(`${appUrl()}/login`);
  }
}
