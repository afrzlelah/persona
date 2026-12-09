import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ keepReceiptImage: z.boolean() });

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("settings").select("finance_keep_receipt").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ keepReceiptImage: data?.finance_keep_receipt ?? false });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Pengaturan keuangan belum dapat dimuat.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { keepReceiptImage } = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("settings").upsert({ user_id: user.id, timezone: "Asia/Jakarta", finance_keep_receipt: keepReceiptImage, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Pengaturan keuangan gagal disimpan.") }, { status });
  }
}
