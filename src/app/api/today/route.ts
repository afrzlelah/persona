import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { loadTodayData } from "@/lib/today-server";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    return NextResponse.json(await loadTodayData(user.id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Agenda tidak dapat dibaca." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
