import "server-only";
import { FINANCE_CATEGORIES, findDuplicateTransactions } from "@/lib/finance.mjs";

export async function ensureFinanceCategories(supabase: any, userId: string) {
  const { data: existing, error } = await supabase.from("category").select("id,user_id,slug,name").eq("user_id", userId).order("created_at");
  if (error) throw error;
  if (!existing?.length) {
    const { error: insertError } = await supabase.from("category").insert(FINANCE_CATEGORIES.map((category) => ({ user_id: userId, ...category })));
    if (insertError && insertError.code !== "23505") throw insertError;
    const { data, error: reloadError } = await supabase.from("category").select("id,user_id,slug,name").eq("user_id", userId).order("created_at");
    if (reloadError) throw reloadError;
    return data ?? [];
  }
  return existing;
}

export async function duplicateTransactions(supabase: any, userId: string, candidate: { amount: number; transactionDate: string; merchant: string }, excludeId?: string) {
  const query = supabase.from("transaction").select("id,type,amount,transaction_date,merchant").eq("user_id", userId).eq("amount", candidate.amount).eq("transaction_date", candidate.transactionDate).limit(50);
  const { data, error } = await query;
  if (error) throw error;
  return findDuplicateTransactions(data ?? [], candidate, excludeId ?? null);
}
