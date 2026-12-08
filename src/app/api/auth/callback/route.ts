import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.exchangeCodeForSession(code);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: allowed } = user?.email
      ? await supabase.from("allowed_emails").select("email").eq("email", user.email.toLowerCase()).maybeSingle()
      : { data: null };
    if (!allowed) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login?error=email_tidak_diizinkan", request.url));
    }
    return NextResponse.redirect(new URL("/inbox", request.url));
  }
  return NextResponse.redirect(new URL("/login?error=oauth", request.url));
}
