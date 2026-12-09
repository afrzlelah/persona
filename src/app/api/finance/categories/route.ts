import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureFinanceCategories } from "@/lib/finance-server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ name: z.string().trim().min(1).max(80) });
const makeSlug = (name: string) => name.toLocaleLowerCase("id-ID").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    return NextResponse.json({ categories: await ensureFinanceCategories(supabase, user.id) });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Kategori belum dapat dimuat.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { name } = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const slug = makeSlug(name);
    if (!slug) return NextResponse.json({ error: "Nama kategori perlu mengandung huruf atau angka." }, { status: 400 });
    const { data, error } = await supabase.from("category").insert({ user_id: user.id, slug, name }).select("id,slug,name").single();
    if (error) throw error;
    return NextResponse.json({ category: data }, { status: 201 });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : (error as { code?: string })?.code === "23505" ? 409 : 500;
    return NextResponse.json({ error: errorMessage(error, "Kategori gagal disimpan.") }, { status });
  }
}
