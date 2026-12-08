import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates.mjs";
import { nextRecallState } from "@/lib/relearn-schedule.mjs";
import { syncRelearnCalendarEvents } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ result: z.enum(["remembered", "forgot"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const { result } = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    const { data: card, error } = await supabase.from("recall_card").select("id,stage,next_due").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!card) return NextResponse.json({ error: "Pertanyaan tidak ditemukan." }, { status: 404 });
    const { data: settings } = await admin.from("settings").select("study_intervals").eq("user_id", user.id).maybeSingle();
    const intervals = Array.isArray(settings?.study_intervals) ? settings.study_intervals as number[] : undefined;
    const next = nextRecallState(card.stage, result, jakartaToday(), intervals);
    const { error: updateError } = await supabase.from("recall_card").update({ stage: next.stage, next_due: next.next_due, last_reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
    if (updateError) throw updateError;
    const { error: logError } = await supabase.from("review_log").insert({ user_id: user.id, card_id: id, result, stage_before: card.stage, stage_after: next.stage, next_due_after: next.next_due });
    if (logError) throw logError;
    let calendarWarning: string | undefined;
    try { await syncRelearnCalendarEvents(user.id); } catch (cause) { calendarWarning = cause instanceof Error ? cause.message : "Kalender Re-learn belum tersinkron."; }
    return NextResponse.json({ ok: true, stage: next.stage, nextDue: next.next_due, calendarWarning });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Review tidak tersimpan." }, { status });
  }
}
