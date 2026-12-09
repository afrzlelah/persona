import "server-only";
import { listCalendarEventRanges, todayRange } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/dates.mjs";
import type { TodayData } from "@/lib/today-types";

export async function loadTodayData(userId: string): Promise<TodayData> {
  const day = todayRange();
  const now = new Date();
  const [calendar, dueResult] = await Promise.all([
    listCalendarEventRanges(userId, [
      day,
      { start: now, end: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000) },
    ]),
    (async () => {
      const supabase = await createSupabaseServerClient();
      return supabase.from("recall_card").select("id,question,stage,next_due,note(title,subject)").eq("user_id", userId).lte("next_due", jakartaToday()).order("next_due").limit(100);
    })(),
  ]);

  const [today, future] = calendar;
  if (dueResult.error) throw dueResult.error;
  const visible = (items: any[]) => items.filter((item) => item.status !== "cancelled" && !(item.description || "").includes("Pengingat otomatis"));
  const deadlines = visible(future.items ?? []).filter((item: any) => ((item.description || "").includes("Jenis: tugas kuliah") || item.summary?.toLowerCase().includes("deadline")));

  return {
    events: visible(today.items ?? []),
    deadlines: deadlines.slice(0, 8),
    relearnDue: (dueResult.data ?? []).map((card: any) => ({
      ...card,
      note: Array.isArray(card.note) ? card.note[0] ?? null : card.note,
    })),
    fetchedAt: Date.now(),
  };
}
