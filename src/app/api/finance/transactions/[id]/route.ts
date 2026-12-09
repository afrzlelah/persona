import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { duplicateTransactions } from "@/lib/finance-server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ type: z.enum(["expense", "income", "transfer", "allocation"]), amount: z.number().int().positive().safe(), categoryId: z.string().uuid(), merchant: z.string().trim().max(240).default(""), note: z.string().max(2000).default(""), transactionDate: z.string().date(), duplicateAcknowledged: z.boolean().default(false) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const input = schema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const { data: category, error: categoryError } = await supabase.from("category").select("id,slug").eq("id", input.categoryId).eq("user_id", user.id).maybeSingle();
    if (categoryError) throw categoryError;
    if (!category) return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 400 });
    if ((input.type === "allocation") !== category.slug.startsWith("tabungan-")) return NextResponse.json({ error: "Alokasi harus memakai kategori tabungan." }, { status: 400 });
    const duplicates = await duplicateTransactions(supabase, user.id, input, id);
    if (duplicates.length && !input.duplicateAcknowledged) return NextResponse.json({ error: "Transaksi mirip ditemukan. Pastikan ini bukan duplikat sebelum lanjut.", duplicates }, { status: 409 });
    const { data, error } = await supabase.from("transaction").update({ type: input.type, amount: input.amount, category_id: input.categoryId, merchant: input.merchant, note: input.note, transaction_date: input.transactionDate, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Transaksi gagal diperbarui.") }, { status });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAllowedUser();
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    const { data: transaction, error: readError } = await supabase.from("transaction").select("image_path").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (readError) throw readError;
    if (!transaction) return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    const { error } = await supabase.from("transaction").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw error;
    let imageWarning: string | undefined;
    if (transaction.image_path) {
      const { error: removeError } = await createSupabaseAdminClient().storage.from("finance-receipts").remove([transaction.image_path]);
      if (removeError) imageWarning = `Transaksi terhapus, tetapi gambar struk belum berhasil dihapus: ${removeError.message}`;
    }
    return NextResponse.json({ ok: true, imageWarning });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Transaksi gagal dihapus.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
