import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_REMINDERS, syncRelearnCalendarEvents } from "@/lib/calendar";
import { DEFAULT_STUDY_INTERVALS } from "@/lib/relearn-schedule.mjs";

const rule = z.object({ label: z.string().trim().min(1).max(60), daysBefore: z.number().int().min(0).max(28).optional(), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), minutesBefore: z.number().int().min(0).max(40320).optional() }).refine((r) => (r.minutesBefore !== undefined) !== (r.daysBefore !== undefined), "Isi menit sebelum atau hari+jam.");
const settingsSchema = z.object({ rapat_acara: z.array(rule).max(5), tugas_kuliah: z.array(rule).max(5), lomba_deadline: z.array(rule).max(5) });

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const [{ data }, { data: study }] = await Promise.all([
      supabase.from("reminder_rule").select("type,rules").eq("user_id", user.id),
      supabase.from("settings").select("study_intervals,relearn_time").eq("user_id", user.id).maybeSingle(),
    ]);
    const result = structuredClone(DEFAULT_REMINDERS);
    for (const row of data ?? []) if (row.type in result && Array.isArray(row.rules)) result[row.type as keyof typeof result] = row.rules;
    return NextResponse.json({ rules: result, studyIntervals: study?.study_intervals ?? DEFAULT_STUDY_INTERVALS, relearnTime: String(study?.relearn_time || "19:00").slice(0, 5) });
  } catch { return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 }); }
}

export async function PUT(request: Request) {
  try {
    const user = await requireAllowedUser();
    const input = await request.json();
    const rules = settingsSchema.parse(input.rules ?? input);
    const intervalsSchema = z.array(z.number().int().min(1).max(365)).min(1).max(12).refine((values) => values.every((value, index) => index === 0 || value > values[index - 1]), "Jenjang harus berurutan naik tanpa duplikat.");
    const studyIntervals = input.studyIntervals === undefined ? null : intervalsSchema.parse(input.studyIntervals);
    const relearnTime = input.relearnTime === undefined ? null : z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).parse(input.relearnTime);
    const supabase = await createSupabaseServerClient();
    for (const [type, value] of Object.entries(rules)) {
      const { error } = await supabase.from("reminder_rule").upsert({ user_id: user.id, type, rules: value }, { onConflict: "user_id,type" });
      if (error) throw error;
    }
    if (studyIntervals || relearnTime) {
      const { data: prior } = await supabase.from("settings").select("relearn_time").eq("user_id", user.id).maybeSingle();
      const { error } = await supabase.from("settings").upsert({ user_id: user.id, timezone: "Asia/Jakarta", ...(studyIntervals ? { study_intervals: studyIntervals } : {}), ...(relearnTime ? { relearn_time: relearnTime } : {}) }, { onConflict: "user_id" });
      if (error) throw error;
      if (relearnTime && String(prior?.relearn_time || "19:00").slice(0, 5) !== relearnTime) {
        try { await syncRelearnCalendarEvents(user.id, true); }
        catch (error) { return NextResponse.json({ ok: true, warning: error instanceof Error ? error.message : "Jam tersimpan, tetapi kalender belum tersinkron." }); }
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Gagal menyimpan pengaturan." }, { status });
  }
}
