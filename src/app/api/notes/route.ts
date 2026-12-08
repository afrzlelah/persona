import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates.mjs";
import { syncRelearnCalendarEvents } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_STUDY_INTERVALS, addDaysWib } from "@/lib/relearn-schedule.mjs";
import { errorMessage } from "@/lib/error-message";

const createSchema = z.object({ title: z.string().trim().min(1).max(240), subject: z.string().trim().max(240).default(""), noteDate: z.string().date(), originalPath: z.string().nullable().optional(), transcription: z.string().max(30000).default(""), questions: z.array(z.object({ question: z.string().trim().min(1).max(1000), origin: z.enum(["self", "ai"]) })).min(1).max(3) });

export async function GET(request: Request) {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const query = new URL(request.url).searchParams.get("q")?.trim();
    let requestQuery = supabase.from("note").select("id,title,subject,note_date,transcription,created_at,recall_card(id,next_due,stage)").eq("user_id", user.id).order("note_date", { ascending: false }).limit(100);
    if (query) requestQuery = requestQuery.textSearch("search_vector", query, { type: "websearch", config: "simple" });
    const { data, error } = await requestQuery;
    if (error) throw error;
    return NextResponse.json({ notes: data ?? [] });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Catatan gagal dimuat." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const input = createSchema.parse(await request.json());
    if (input.originalPath && !input.originalPath.startsWith(`${user.id}/`)) return NextResponse.json({ error: "Foto catatan tidak valid." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    const { data: settings } = await admin.from("settings").select("study_intervals").eq("user_id", user.id).maybeSingle();
    const intervals = Array.isArray(settings?.study_intervals) ? settings.study_intervals as number[] : DEFAULT_STUDY_INTERVALS;
    const today = jakartaToday();
    const { data: note, error: noteError } = await supabase.from("note").insert({ user_id: user.id, title: input.title, subject: input.subject, note_date: input.noteDate, original_path: input.originalPath ?? null, transcription: input.transcription }).select("id").single();
    if (noteError) throw noteError;
    const { error: cardsError } = await supabase.from("recall_card").insert(input.questions.map(({ question, origin }) => ({ user_id: user.id, note_id: note.id, question, origin, stage: 1, next_due: addDaysWib(today, intervals[0] || 1) })));
    if (cardsError) throw cardsError;
    let calendarWarning: string | undefined;
    try { await syncRelearnCalendarEvents(user.id); } catch (error) { calendarWarning = errorMessage(error, "Kalender Re-learn belum tersinkron."); }
    return NextResponse.json({ id: note.id, calendarWarning }, { status: 201 });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Catatan gagal disimpan." }, { status });
  }
}
