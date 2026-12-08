import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates.mjs";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("recall_card").select("id,question,stage,next_due,note_id,note(title,subject,transcription)").eq("user_id", user.id).lte("next_due", jakartaToday()).order("next_due").order("created_at");
    if (error) throw error;
    return NextResponse.json({ cards: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Sesi Re-learn gagal dimuat." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
