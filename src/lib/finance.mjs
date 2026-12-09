export const FINANCE_CATEGORIES = Object.freeze([
  { slug: "makan", name: "Makan" },
  { slug: "ngopi", name: "Ngopi" },
  { slug: "rokok", name: "Rokok" },
  { slug: "gf", name: "GF" },
  { slug: "tabungan-jangka-pendek", name: "Tabungan jangka pendek" },
  { slug: "tabungan-jangka-panjang", name: "Tabungan jangka panjang" },
  { slug: "lainnya", name: "Lainnya" },
]);

const multiplierFor = (unit = "") => ({ rb: 1_000n, ribu: 1_000n, k: 1_000n, jt: 1_000_000n, juta: 1_000_000n }[unit.toLowerCase()] || 1n);

export function parseIndonesianAmount(input) {
  if (typeof input !== "string") return null;
  const match = input.match(/(?:\brp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(ribu|rb|k|jt|juta)?\b/i);
  if (!match) return null;
  const token = match[1];
  const unit = (match[2] || "").toLowerCase();
  const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(token);
  let whole;
  let fraction = "";
  if (grouped) {
    whole = token.replace(/[.,]/g, "");
  } else {
    const decimal = token.match(/^(\d+)(?:[.,](\d{1,2}))?$/);
    if (!decimal) return null;
    whole = decimal[1];
    fraction = decimal[2] || "";
    if (fraction && !unit) return null;
  }
  const denominator = 10n ** BigInt(fraction.length);
  const rupiah = ((BigInt(whole) * denominator + BigInt(fraction || "0")) * multiplierFor(unit)) / denominator;
  if (rupiah <= 0n || rupiah > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(rupiah);
}

function dateFromJakarta(value = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
}

export function addDaysWib(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function weekStartWib(date) {
  const value = new Date(`${dateFromJakarta(date)}T12:00:00Z`);
  const day = value.getUTCDay();
  value.setUTCDate(value.getUTCDate() - ((day + 6) % 7));
  return value.toISOString().slice(0, 10);
}

export function weekEndWib(date) {
  return addDaysWib(weekStartWib(date), 6);
}

export function suggestFinanceCategory(text) {
  const normalized = text.toLocaleLowerCase("id-ID");
  if (/\btabungan\s+(?:jangka\s+)?panjang\b/.test(normalized)) return "tabungan-jangka-panjang";
  if (/\btabungan\s+(?:jangka\s+)?pendek\b/.test(normalized)) return "tabungan-jangka-pendek";
  if (/\b(?:tabungan|nabung|menabung|investasi)\b/.test(normalized)) return "tabungan-jangka-pendek";
  if (/\b(?:gf|pacar|girlfriend)\b/.test(normalized)) return "gf";
  if (/\b(?:rokok|rokok|vape|tembakau)\b/.test(normalized)) return "rokok";
  if (/\b(?:kopi|coffee|ngopi|cappuccino|latte|americano|espresso)\b/.test(normalized)) return "ngopi";
  if (/\b(?:bakso|nasi|makan|ayam|mie|mi|soto|warteg|roti|makanan|sarapan|lunch|dinner)\b/.test(normalized)) return "makan";
  return "lainnya";
}

function typeFor(text, category) {
  const normalized = text.toLocaleLowerCase("id-ID");
  if (category.startsWith("tabungan-") || /\b(?:alokasi|simpan ke tabungan)\b/.test(normalized)) return "allocation";
  if (/\b(?:transfer|tf|pindah dana)\b/.test(normalized)) return "transfer";
  if (/\b(?:pemasukan|gaji|refund|uang masuk|terima uang|dibayar)\b/.test(normalized)) return "income";
  return "expense";
}

function merchantFor(text) {
  return text
    .replace(/(?:\brp\.?\s*)?\d{1,3}(?:[.,]\d{3})+\s*(?:ribu|rb|k|jt|juta)?\b/ig, " ")
    .replace(/(?:\brp\.?\s*)?\d+(?:[.,]\d{1,2})?\s*(?:ribu|rb|k|jt|juta)\b/ig, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\b(?:beli|bayar|buat|isi|transfer|tf|pindah dana|alokasi|pemasukan|pengeluaran|uang|tabungan|nabung|menabung|ke|dari|sebesar|rp)\b/ig, " ")
    .replace(/[.,:;\-]+/g, " ").trim().replace(/\s+/g, " ");
}

export function parseQuickTransaction(text, today = new Date()) {
  const amount = parseIndonesianAmount(text);
  if (!amount) return { error: "Nominal belum terbaca. Contoh penulisan: 15rb, 12k, atau 28.000." };
  const category = suggestFinanceCategory(text);
  const type = typeFor(text, category);
  const normalized = text.toLocaleLowerCase("id-ID");
  let transactionDate = dateFromJakarta(today);
  if (/\b(?:kemarin|semalam)\b/.test(normalized)) transactionDate = addDaysWib(transactionDate, -1);
  if (/\b(?:besok|nanti)\b/.test(normalized)) transactionDate = addDaysWib(transactionDate, 1);
  const uncertainFields = category === "lainnya" ? ["category"] : [];
  if (/\btabungan\b/.test(normalized) && !/\bjangka\s+(?:pendek|panjang)\b/.test(normalized)) uncertainFields.push("category");
  return { amount, type, categorySlug: category, merchant: merchantFor(text), note: text.trim(), transactionDate, source: "quick", uncertainFields };
}

function isSpending(transaction) {
  return transaction.type === "expense";
}

/**
 * @param {any[]} transactions
 * @param {number | null | undefined} weeklyLimit
 * @param {string | Date} [referenceDate]
 */
export function calculateWeeklySummary(transactions, weeklyLimit, referenceDate = new Date()) {
  const weekStart = weekStartWib(referenceDate);
  const weekEnd = addDaysWib(weekStart, 6);
  const current = transactions.filter((item) => item.transaction_date >= weekStart && item.transaction_date <= weekEnd);
  const spent = current.filter(isSpending).reduce((total, item) => total + Number(item.amount), 0);
  const limit = weeklyLimit === null || weeklyLimit === undefined ? null : Number(weeklyLimit);
  return {
    weekStart,
    weekEnd,
    spent,
    limit,
    remaining: limit === null ? null : limit - spent,
    exceeded: limit !== null && spent > limit,
    byCategory: current.filter(isSpending).reduce((totals, item) => {
      const name = item.category?.name || item.category_name || "Lainnya";
      totals[name] = (totals[name] || 0) + Number(item.amount);
      return totals;
    }, {}),
  };
}

export function monthRange(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new Error("Bulan harus memakai format YYYY-MM.");
  const year = Number(match[1]);
  const monthIndex = Number(match[2]);
  const first = `${match[1]}-${match[2]}-01`;
  const nextMonth = new Date(Date.UTC(year, monthIndex, 1, 12));
  const last = new Date(nextMonth.getTime() - 86_400_000).toISOString().slice(0, 10);
  return { start: first, end: last };
}

export function weeksOverlappingMonth(month) {
  const { start, end } = monthRange(month);
  const weeks = [];
  for (let startOfWeek = weekStartWib(start); startOfWeek <= end; startOfWeek = addDaysWib(startOfWeek, 7)) weeks.push(startOfWeek);
  return weeks;
}

export function buildMonthlyReport(transactions, budgets, month) {
  const { start, end } = monthRange(month);
  const inMonth = transactions.filter((item) => item.transaction_date >= start && item.transaction_date <= end);
  const budgetsByWeek = new Map(budgets.map((budget) => [budget.week_start, Number(budget.weekly_limit ?? budget.limit_amount)]));
  const weeks = weeksOverlappingMonth(month);
  const overBudgetWeeks = weeks.filter((weekStart) => {
    const limit = budgetsByWeek.get(weekStart);
    if (limit === undefined) return false;
    const weekEnd = addDaysWib(weekStart, 6);
    const spent = transactions.filter((item) => item.transaction_date >= weekStart && item.transaction_date <= weekEnd && isSpending(item)).reduce((total, item) => total + Number(item.amount), 0);
    return spent > limit;
  });
  const expenseRows = inMonth.filter(isSpending);
  const categoryTotals = expenseRows.reduce((totals, item) => {
    const name = item.category?.name || item.category_name || "Lainnya";
    totals[name] = (totals[name] || 0) + Number(item.amount);
    return totals;
  }, {});
  return {
    month,
    transactions: inMonth,
    expenseTotal: expenseRows.reduce((total, item) => total + Number(item.amount), 0),
    incomeTotal: inMonth.filter((item) => item.type === "income").reduce((total, item) => total + Number(item.amount), 0),
    transferTotal: inMonth.filter((item) => item.type === "transfer").reduce((total, item) => total + Number(item.amount), 0),
    allocationTotal: inMonth.filter((item) => item.type === "allocation").reduce((total, item) => total + Number(item.amount), 0),
    categoryTotals,
    overBudgetWeekCount: overBudgetWeeks.length,
    overBudgetWeeks,
  };
}

/**
 * @param {any[]} existing
 * @param {{ amount: number; transactionDate: string; merchant: string }} candidate
 * @param {string | null} [excludeId]
 */
export function findDuplicateTransactions(existing, candidate, excludeId = null) {
  const merchant = (candidate.merchant || "").trim().toLocaleLowerCase("id-ID");
  if (!merchant) return [];
  return existing.filter((item) => item.id !== excludeId && Number(item.amount) === Number(candidate.amount) && item.transaction_date === candidate.transactionDate && (item.merchant || "").trim().toLocaleLowerCase("id-ID") === merchant);
}
