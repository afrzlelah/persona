import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await params;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("inbox_item").update({ status: "rejected" }).eq("id", id).eq("user_id", user.id).eq("status", "pending_confirmation").select("id").maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Pesan tidak ditemukan atau sudah diproses." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 }); }
}
