import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { extractedScheduleSchema } from "@/lib/extraction-schema.mjs";
import { createCalendarEvent, DEFAULT_REMINDERS, type ReminderRules } from "@/lib/calendar";

const bodySchema = z.object({ schedules: z.array(extractedScheduleSchema).min(1).max(12) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let inboxId: string | undefined;
  try {
    const user = await requireAllowedUser();
    const { id } = await params;
    inboxId = id;
    const body = bodySchema.parse(await request.json());
    if (body.schedules.some((item) => !item.date || item.uncertain_fields.includes("date"))) return NextResponse.json({ error: "Isi atau pastikan tanggal setiap agenda sebelum menyimpan." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const { data: inbox, error: inboxError } = await supabase.from("inbox_item").select("id,status").eq("id", id).eq("user_id", user.id).single();
    if (inboxError || !inbox) return NextResponse.json({ error: "Pesan Inbox tidak ditemukan." }, { status: 404 });
    if (inbox.status !== "pending_confirmation" && inbox.status !== "sync_failed") return NextResponse.json({ error: "Pesan ini sudah diproses." }, { status: 409 });
    const { data: claimed, error: claimError } = await supabase.from("inbox_item").update({ status: "approved", extraction_json: { schedules: body.schedules } })
      .eq("id", id).eq("user_id", user.id).in("status", ["pending_confirmation", "sync_failed"]).select("id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return NextResponse.json({ error: "Pesan ini sedang diproses atau sudah disimpan." }, { status: 409 });
    const { data: rows } = await supabase.from("reminder_rule").select("type,rules").eq("user_id", user.id);
    const { data: existingAgenda } = await supabase.from("agenda_item").select("*").eq("user_id", user.id).eq("inbox_item_id", id);
    const rulesByType = structuredClone(DEFAULT_REMINDERS) as ReminderRules;
    for (const row of rows ?? []) if (row.type in rulesByType && Array.isArray(row.rules)) rulesByType[row.type as keyof ReminderRules] = row.rules;
    const saved = [];
    const errors: string[] = [];
    for (const [sourceIndex, item] of body.schedules.entries()) {
      const isAllDay = !item.start_time;
      const startAt = isAllDay ? null : `${item.date}T${item.start_time}:00+07:00`;
      const endAt = item.end_time ? `${item.date}T${item.end_time}:00+07:00` : null;
      if (item.end_time && item.start_time && item.end_time <= item.start_time) { errors.push(`${item.title}: jam selesai harus setelah jam mulai.`); continue; }
      const agendaData = {
        user_id: user.id, inbox_item_id: id, source_index: sourceIndex, type: item.type, title: item.title, start_date: item.date,
        starts_at: startAt, ends_at: endAt, is_all_day: isAllDay, location: item.location, notes: item.notes, status: "pending_sync",
      };
      const existing = existingAgenda?.find((row) => row.source_index === sourceIndex);
      const query = existing
        ? supabase.from("agenda_item").update(agendaData).eq("id", existing.id).eq("user_id", user.id)
        : supabase.from("agenda_item").insert(agendaData);
      const { data: agenda, error: insertError } = await query.select("*").single();
      if (insertError || !agenda) { errors.push(`${item.title}: gagal menyimpan agenda.`); continue; }
      try {
        const result = await createCalendarEvent(user.id, agenda, rulesByType[item.type]);
        const { data: updated, error: updateError } = await supabase.from("agenda_item").update({ google_event_id: result.id, google_reminder_event_ids: result.reminderIds, status: "scheduled" }).eq("id", agenda.id).eq("user_id", user.id).select("id,title,google_event_id").single();
        if (updateError) throw updateError;
        saved.push({ ...updated, warnings: result.warnings });
      } catch (error) {
        await supabase.from("agenda_item").update({ status: "sync_failed" }).eq("id", agenda.id).eq("user_id", user.id);
        errors.push(`${item.title}: ${error instanceof Error ? error.message : "gagal dibuat di Google Calendar."}`);
      }
    }
    await supabase.from("inbox_item").update({ status: errors.length ? "sync_failed" : "approved", extraction_json: { schedules: body.schedules } }).eq("id", id).eq("user_id", user.id);
    return NextResponse.json({ saved, errors }, { status: errors.length && !saved.length ? 502 : 200 });
  } catch (error) {
    if (inboxId && !(error instanceof Error && error.message === "UNAUTHORIZED")) {
      try {
        const supabase = await createSupabaseServerClient();
        await supabase.from("inbox_item").update({ status: "sync_failed" }).eq("id", inboxId);
      } catch { /* The primary error is returned; retry is available from the saved inbox row if the database is reachable. */ }
    }
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Gagal menyetujui agenda." }, { status });
  }
}
