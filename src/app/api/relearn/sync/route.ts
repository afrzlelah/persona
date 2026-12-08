import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { syncRelearnCalendarEvents } from "@/lib/calendar";
import { errorMessage } from "@/lib/error-message";

export async function POST() {
  try {
    const user = await requireAllowedUser();
    const result = await syncRelearnCalendarEvents(user.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: errorMessage(error, "Sinkronisasi Re-learn gagal.") },
      { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 },
    );
  }
}
