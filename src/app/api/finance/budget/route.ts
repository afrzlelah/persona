import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/dates.mjs";
import { weekStartWib } from "@/lib/finance.mjs";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ weeklyLimit: z.number().int().safe().min(0) });

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const weekStart = weekStartWib(jakartaToday());
    const { data, error } = await supabase.from("weekly_budget").select("weekly_limit").eq("user_id", user.id).eq("week_start", weekStart).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ weekStart, weeklyLimit: data?.weekly_limit === undefined ? null : Number(data.weekly_limit) });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Batas mingguan belum dapat dimuat.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { weeklyLimit } = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const weekStart = weekStartWib(jakartaToday());
    const { error } = await supabase.from("weekly_budget").upsert({ user_id: user.id, week_start: weekStart, weekly_limit: weeklyLimit, updated_at: new Date().toISOString() }, { onConflict: "user_id,week_start" });
    if (error) throw error;
    return NextResponse.json({ ok: true, weekStart, weeklyLimit });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Batas mingguan gagal disimpan.") }, { status });
  }
}
