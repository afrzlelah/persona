import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { listCalendarEvents, todayRange } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/dates.mjs";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const { start, end } = todayRange();
    const [today, supabase] = await Promise.all([listCalendarEvents(user.id, start, end), createSupabaseServerClient()]);
    const future = await listCalendarEvents(user.id, new Date(), new Date(Date.now() + 90 * 24 * 60 * 60 * 1000));
    const { data: relearnDue, error: dueError } = await supabase.from("recall_card").select("id,question,stage,next_due,note(title,subject)").eq("user_id", user.id).lte("next_due", jakartaToday()).order("next_due").limit(100);
    if (dueError) throw dueError;
    const visible = (items: any[]) => items.filter((item) => item.status !== "cancelled" && !(item.description || "").includes("Pengingat otomatis"));
    const deadlines = visible(future.items ?? []).filter((item: any) => ((item.description || "").includes("Jenis: tugas kuliah") || item.summary?.toLowerCase().includes("deadline")));
    return NextResponse.json({ events: visible(today.items ?? []), deadlines: deadlines.slice(0, 8), relearnDue: relearnDue ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Agenda tidak dapat dibaca." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
