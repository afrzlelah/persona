import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { duplicateTransactions } from "@/lib/finance-server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({
  confirmed: z.literal(true),
  amount: z.number().int().positive().safe(),
  type: z.enum(["expense", "income", "transfer", "allocation"]),
  categoryId: z.string().uuid(),
  merchant: z.string().trim().max(240).default(""),
  note: z.string().max(2000).default(""),
  transactionDate: z.string().date(),
  source: z.enum(["quick", "receipt", "manual"]),
  imagePath: z.string().max(500).nullable().optional(),
  duplicateAcknowledged: z.boolean().default(false),
});

async function ensureCategory(supabase: any, userId: string, categoryId: string, type: string) {
  const { data: category, error } = await supabase.from("category").select("id,slug,name").eq("id", categoryId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!category) throw new Error("Kategori tidak ditemukan.");
  const isSavings = category.slug.startsWith("tabungan-");
  if ((type === "allocation") !== isSavings) throw new Error("Pilih kategori tabungan untuk alokasi; kategori tabungan bukan pengeluaran.");
  return category;
}

export async function GET(request: Request) {
  try {
    const user = await requireAllowedUser();
    const url = new URL(request.url);
    const supabase = await createSupabaseServerClient();
    const rawLimit = Number(url.searchParams.get("limit") || 50);
    const rawOffset = Number(url.searchParams.get("offset") || 0);
    const limit = Number.isInteger(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;
    const offset = Number.isInteger(rawOffset) ? Math.max(0, rawOffset) : 0;
    let query = supabase.from("transaction").select("id,type,amount,category_id,category(id,slug,name),merchant,note,transaction_date,source,image_path,created_at,updated_at").eq("user_id", user.id).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const q = url.searchParams.get("q")?.trim();
    if (from) query = query.gte("transaction_date", from);
    if (to) query = query.lte("transaction_date", to);
    if (q) query = query.textSearch("search_vector", q, { type: "websearch", config: "simple" });
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ transactions: data ?? [], hasMore: (data ?? []).length === limit, nextOffset: offset + (data ?? []).length });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Riwayat transaksi belum dapat dimuat.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const input = schema.parse(await request.json());
    if (input.source === "receipt" && !input.imagePath) return NextResponse.json({ error: "Gambar struk tidak ditemukan. Unggah ulang sebelum menyimpan." }, { status: 400 });
    if (input.imagePath && !input.imagePath.startsWith(`${user.id}/pending/`)) return NextResponse.json({ error: "Referensi gambar tidak valid." }, { status: 400 });
    const supabase = await createSupabaseServerClient();
    const category = await ensureCategory(supabase, user.id, input.categoryId, input.type);
    const duplicates = await duplicateTransactions(supabase, user.id, input);
    if (duplicates.length && !input.duplicateAcknowledged) return NextResponse.json({ error: "Transaksi mirip ditemukan. Pastikan ini bukan duplikat sebelum lanjut.", duplicates }, { status: 409 });
    const { data: transaction, error } = await supabase.from("transaction").insert({
      user_id: user.id,
      type: input.type,
      amount: input.amount,
      category_id: category.id,
      merchant: input.merchant,
      note: input.note,
      transaction_date: input.transactionDate,
      source: input.source,
      image_path: input.imagePath ?? null,
    }).select("id").single();
    if (error) throw error;

    let imageWarning: string | undefined;
    if (input.imagePath) {
      const { data: settings, error: settingsError } = await supabase.from("settings").select("finance_keep_receipt").eq("user_id", user.id).maybeSingle();
      const storage = createSupabaseAdminClient().storage.from("finance-receipts");
      if (settingsError) {
        imageWarning = `Transaksi tersimpan, tetapi pengaturan gambar tidak terbaca; gambar tetap tersimpan privat sementara: ${settingsError.message}`;
      } else if (settings?.finance_keep_receipt) {
        const filename = input.imagePath.split("/").at(-1)!;
        const retainedPath = `${user.id}/transactions/${filename}`;
        const { error: moveError } = await storage.move(input.imagePath, retainedPath);
        if (moveError) imageWarning = `Transaksi tersimpan, tetapi gambar belum dipindah ke penyimpanan arsip: ${moveError.message}`;
        else {
          const { error: updateError } = await supabase.from("transaction").update({ image_path: retainedPath }).eq("id", transaction.id).eq("user_id", user.id);
          if (updateError) imageWarning = `Transaksi tersimpan dan gambar tetap privat, tetapi referensinya belum diperbarui: ${updateError.message}`;
        }
      } else {
        const { error: removeError } = await storage.remove([input.imagePath]);
        if (removeError) imageWarning = `Transaksi tersimpan, tetapi gambar sementara belum terhapus: ${removeError.message}`;
        else {
          const { error: clearError } = await supabase.from("transaction").update({ image_path: null }).eq("id", transaction.id).eq("user_id", user.id);
          if (clearError) imageWarning = `Transaksi tersimpan; gambar sudah terhapus, tetapi referensi perlu dibersihkan: ${clearError.message}`;
        }
      }
    }
    return NextResponse.json({ id: transaction.id, imageWarning }, { status: 201 });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : (error as { code?: string })?.code === "23505" ? 409 : 500;
    return NextResponse.json({ error: errorMessage(error, "Transaksi gagal disimpan."), ...(status === 409 && (error as { duplicates?: unknown })?.duplicates ? { duplicates: (error as { duplicates: unknown }).duplicates } : {}) }, { status });
  }
}
