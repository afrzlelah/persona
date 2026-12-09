import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ name: z.string().trim().min(1).max(80) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const { name } = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("category").update({ name, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).select("id,slug,name").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ category: data });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : (error as { code?: string })?.code === "23505" ? 409 : 500;
    return NextResponse.json({ error: errorMessage(error, "Nama kategori gagal diubah.") }, { status });
  }
}
