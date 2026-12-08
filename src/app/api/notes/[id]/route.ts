import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addDaysWib } from "@/lib/relearn-schedule.mjs";
import { jakartaToday } from "@/lib/dates.mjs";
import { syncRelearnCalendarEvents } from "@/lib/calendar";
import { errorMessage } from "@/lib/error-message";

const updateSchema = z.object({ title: z.string().trim().min(1).max(240), subject: z.string().trim().max(240), noteDate: z.string().date(), transcription: z.string().max(30000), questions: z.array(z.object({ id: z.string().uuid().optional(), question: z.string().trim().min(1).max(1000), origin: z.enum(["self", "ai"]) })).min(1).max(3) });

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("note").select("*,recall_card(*)").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Catatan tidak ditemukan." }, { status: 404 });
    let imageUrl: string | null = null;
    if (data.original_path) {
      const { data: signed, error: signedError } = await createSupabaseAdminClient().storage.from("study-notes").createSignedUrl(data.original_path, 3600);
      if (signedError) throw signedError;
      imageUrl = signed.signedUrl;
    }
    return NextResponse.json({ note: data, imageUrl });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Catatan gagal dibuka." }, { status });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const input = updateSchema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const { error: noteError } = await supabase.from("note").update({ title: input.title, subject: input.subject, note_date: input.noteDate, transcription: input.transcription, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
    if (noteError) throw noteError;
    const { data: existing, error: getError } = await supabase.from("recall_card").select("id").eq("note_id", id).eq("user_id", user.id);
    if (getError) throw getError;
    const existingIds = new Set((existing ?? []).map((row) => row.id));
    const submittedIds = new Set(input.questions.flatMap((q) => q.id ? [q.id] : []));
    for (const old of existing ?? []) if (!submittedIds.has(old.id)) {
      const { error } = await supabase.from("recall_card").delete().eq("id", old.id).eq("user_id", user.id);
      if (error) throw error;
    }
    for (const item of input.questions) {
      if (item.id && existingIds.has(item.id)) {
        const { error } = await supabase.from("recall_card").update({ question: item.question, origin: item.origin, updated_at: new Date().toISOString() }).eq("id", item.id).eq("user_id", user.id);
        if (error) throw error;
      } else {
        const admin = createSupabaseAdminClient();
        const { data: settings } = await admin.from("settings").select("study_intervals").eq("user_id", user.id).maybeSingle();
        const firstInterval = Array.isArray(settings?.study_intervals) ? Number(settings.study_intervals[0]) : 1;
        const { error } = await supabase.from("recall_card").insert({ user_id: user.id, note_id: id, question: item.question, origin: item.origin, stage: 1, next_due: addDaysWib(jakartaToday(), firstInterval || 1) });
        if (error) throw error;
      }
    }
    let calendarWarning: string | undefined;
    try { await syncRelearnCalendarEvents(user.id); } catch (error) { calendarWarning = errorMessage(error, "Kalender Re-learn belum tersinkron."); }
    return NextResponse.json({ ok: true, calendarWarning });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Catatan gagal disimpan." }, { status });
  }
}
