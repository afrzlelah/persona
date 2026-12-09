import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { listCalendarEventRanges, todayRange } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/dates.mjs";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const todayRangeValue = todayRange();
    const now = new Date();
    const [calendar, dueResult] = await Promise.all([
      listCalendarEventRanges(user.id, [
        todayRangeValue,
        { start: now, end: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000) },
      ]),
      (async () => {
        const supabase = await createSupabaseServerClient();
        return supabase.from("recall_card").select("id,question,stage,next_due,note(title,subject)").eq("user_id", user.id).lte("next_due", jakartaToday()).order("next_due").limit(100);
      })(),
    ]);
    const [today, future] = calendar;
    const { data: relearnDue, error: dueError } = dueResult;
    if (dueError) throw dueError;
    const visible = (items: any[]) => items.filter((item) => item.status !== "cancelled" && !(item.description || "").includes("Pengingat otomatis"));
    const deadlines = visible(future.items ?? []).filter((item: any) => ((item.description || "").includes("Jenis: tugas kuliah") || item.summary?.toLowerCase().includes("deadline")));
    return NextResponse.json({ events: visible(today.items ?? []), deadlines: deadlines.slice(0, 8), relearnDue: relearnDue ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Agenda tidak dapat dibaca." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
