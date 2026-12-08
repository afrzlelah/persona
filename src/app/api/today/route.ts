import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { listCalendarEvents, todayRange } from "@/lib/calendar";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const { start, end } = todayRange();
    const today = await listCalendarEvents(user.id, start, end);
    const future = await listCalendarEvents(user.id, new Date(), new Date(Date.now() + 90 * 24 * 60 * 60 * 1000));
    const visible = (items: any[]) => items.filter((item) => item.status !== "cancelled" && !(item.description || "").includes("Pengingat otomatis"));
    const deadlines = visible(future.items ?? []).filter((item: any) => ((item.description || "").includes("Jenis: tugas kuliah") || item.summary?.toLowerCase().includes("deadline")));
    return NextResponse.json({ events: visible(today.items ?? []), deadlines: deadlines.slice(0, 8) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Agenda tidak dapat dibaca." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
