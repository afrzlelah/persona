import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseQuickTransaction } from "@/lib/finance.mjs";
import { duplicateTransactions, ensureFinanceCategories } from "@/lib/finance-server";
import { errorMessage } from "@/lib/error-message";

const schema = z.object({ text: z.string().trim().min(1).max(500) });

export async function POST(request: Request) {
  try {
    const user = await requireAllowedUser();
    const { text } = schema.parse(await request.json());
    const extraction = parseQuickTransaction(text);
    if ("error" in extraction) return NextResponse.json({ error: extraction.error }, { status: 422 });
    const supabase = await createSupabaseServerClient();
    const categories = await ensureFinanceCategories(supabase, user.id);
    const category = categories.find((item: { slug: string }) => item.slug === extraction.categorySlug) ?? categories.find((item: { slug: string }) => item.slug === "lainnya");
    const duplicates = await duplicateTransactions(supabase, user.id, { amount: extraction.amount, transactionDate: extraction.transactionDate, merchant: extraction.merchant });
    return NextResponse.json({ draft: { ...extraction, categoryId: category?.id ?? null, categoryName: category?.name ?? "Lainnya" }, duplicates });
  } catch (error) {
    const status = error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : error instanceof z.ZodError ? 400 : 500;
    return NextResponse.json({ error: errorMessage(error, "Teks belum dapat diurai.") }, { status });
  }
}
