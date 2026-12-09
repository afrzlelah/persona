import { NextResponse } from "next/server";
import { requireAllowedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaToday } from "@/lib/dates.mjs";
import { calculateWeeklySummary, weekStartWib, addDaysWib } from "@/lib/finance.mjs";
import { ensureFinanceCategories } from "@/lib/finance-server";
import { errorMessage } from "@/lib/error-message";

export async function GET() {
  try {
    const user = await requireAllowedUser();
    const supabase = await createSupabaseServerClient();
    const today = jakartaToday();
    const weekStart = weekStartWib(today);
    const weekEnd = addDaysWib(weekStart, 6);
    const [categories, transactionsResult, budgetResult] = await Promise.all([
      ensureFinanceCategories(supabase, user.id),
      supabase.from("transaction").select("id,type,amount,category_id,category(name,slug),merchant,note,transaction_date,source,image_path,created_at").eq("user_id", user.id).gte("transaction_date", weekStart).lte("transaction_date", weekEnd).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).limit(500),
      supabase.from("weekly_budget").select("weekly_limit").eq("user_id", user.id).eq("week_start", weekStart).maybeSingle(),
    ]);
    if (transactionsResult.error) throw transactionsResult.error;
    if (budgetResult.error) throw budgetResult.error;
    const transactions = transactionsResult.data ?? [];
    const summary = calculateWeeklySummary(transactions, budgetResult.data?.weekly_limit === undefined ? null : Number(budgetResult.data.weekly_limit), today);
    const recent = transactions.slice(0, 6);
    return NextResponse.json({ summary, transactions: recent, categories });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error, "Ringkasan keuangan belum dapat dimuat.") }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
