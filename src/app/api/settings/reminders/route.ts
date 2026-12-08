import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_REMINDERS } from "@/lib/calendar";

const rule = z.object({ label: z.string().trim().min(1).max(60), daysBefore: z.number().int().min(0).max(28).optional(), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), minutesBefore: z.number().int().min(0).max(40320).optional() }).refine((r) => (r.minutesBefore !== undefined) !== (r.daysBefore !== undefined), "Isi menit sebelum atau hari+jam.");
const settingsSchema = z.object({ rapat_acara: z.array(rule).max(5), tugas_kuliah: z.array(rule).max(5), lomba_deadline: z.array(rule).max(5) });

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.from("reminder_rule").select("type,rules").eq("user_id", user.id);
    const result = structuredClone(DEFAULT_REMINDERS);
    for (const row of data ?? []) if (row.type in result && Array.isArray(row.rules)) result[row.type as keyof typeof result] = row.rules;
    return NextResponse.json({ rules: result });
  } catch { return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 }); }
}

export async function PUT(request: Request) {
  try {
    const user = await requireAllowedUser();
    const rules = settingsSchema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    for (const [type, value] of Object.entries(rules)) {
      const { error } = await supabase.from("reminder_rule").upsert({ user_id: user.id, type, rules: value }, { onConflict: "user_id,type" });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Gagal menyimpan pengaturan." }, { status });
  }
}
