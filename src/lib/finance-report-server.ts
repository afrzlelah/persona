import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildMonthlyReport, monthRange, weeksOverlappingMonth, addDaysWib } from "@/lib/finance.mjs";

export async function loadMonthlyFinanceReport(userId: string, month: string) {
  const supabase = await createSupabaseServerClient();
  const { start, end } = monthRange(month);
  const weeks = weeksOverlappingMonth(month);
  const firstWeek = weeks[0];
  const lastWeekEnd = addDaysWib(weeks.at(-1)!, 6);
  const [transactionsResult, budgetsResult] = await Promise.all([
    supabase.from("transaction").select("id,type,amount,category_id,category(name,slug),merchant,note,transaction_date,source,image_path,created_at").eq("user_id", userId).gte("transaction_date", firstWeek).lte("transaction_date", lastWeekEnd).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
    supabase.from("weekly_budget").select("week_start,weekly_limit").eq("user_id", userId).gte("week_start", firstWeek).lte("week_start", weeks.at(-1)!)
  ]);
  if (transactionsResult.error) throw transactionsResult.error;
  if (budgetsResult.error) throw budgetsResult.error;
  return buildMonthlyReport(transactionsResult.data ?? [], budgetsResult.data ?? [], month);
}

export { monthRange };

export function financeCsv(report: ReturnType<typeof buildMonthlyReport>) {
  const escape = (value: unknown) => {
    let text = String(value ?? "");
    if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const lines = [
    ["tanggal", "tipe", "nominal_rupiah", "kategori", "tempat_penerima", "catatan", "sumber"].map(escape).join(","),
    ...report.transactions.map((item: any) => [item.transaction_date, item.type, Number(item.amount), item.category?.name ?? "Lainnya", item.merchant, item.note, item.source].map(escape).join(",")),
    "",
    ["ringkasan", "nominal_rupiah"].map(escape).join(","),
    ["total_pengeluaran", report.expenseTotal].map(escape).join(","),
    ["total_pemasukan", report.incomeTotal].map(escape).join(","),
    ["total_alokasi_tabungan", report.allocationTotal].map(escape).join(","),
    ["total_transfer", report.transferTotal].map(escape).join(","),
    ["minggu_melebihi_batas", report.overBudgetWeekCount].map(escape).join(","),
    ...Object.entries(report.categoryTotals).map(([category, amount]) => [`pengeluaran_${category}`, amount].map(escape).join(","))
  ];
  return `\ufeff${lines.join("\r\n")}`;
}
