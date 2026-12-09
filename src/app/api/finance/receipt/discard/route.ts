import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ path: z.string().min(1).max(500) });

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { path } = schema.parse(await request.json());
    if (!path.startsWith(`${user.id}/pending/`)) return NextResponse.json({ error: "Referensi gambar tidak valid." }, { status: 400 });
    const { error } = await createSupabaseAdminClient().storage.from("finance-receipts").remove([path]);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Gambar struk belum dapat dibuang.") }, { status });
  }
}
