import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) return NextResponse.json({ error: "Sesi belum dapat diakhiri." }, { status: 500 });
  return NextResponse.json({ signedOut: true });
}
