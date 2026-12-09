import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthlyReport,
  calculateWeeklySummary,
  parseIndonesianAmount,
  parseQuickTransaction,
  weekStartWib,
} from "../src/lib/finance.mjs";

test("mengurai nominal ala Indonesia menjadi integer rupiah", () => {
  assert.equal(parseIndonesianAmount("bakso 15rb"), 15_000);
  assert.equal(parseIndonesianAmount("kopi 12k"), 12_000);
  assert.equal(parseIndonesianAmount("rokok 28.000"), 28_000);
  assert.equal(parseIndonesianAmount("transfer tabungan 200rb"), 200_000);
  assert.equal(parseIndonesianAmount("parkir 2000"), 2_000);
  assert.equal(parseIndonesianAmount("kopi 1,5jt"), 1_500_000);
  assert.equal(Number.isInteger(parseIndonesianAmount("Rp 2,5rb")), true);
});

test("menebak tipe dan kategori dengan tanda ketidakpastian saat perlu dicek", () => {
  const bakso = parseQuickTransaction("bakso 15rb", "2026-12-09");
  assert.equal(bakso.type, "expense");
  assert.equal(bakso.categorySlug, "makan");
  assert.equal(bakso.merchant, "bakso");

  const coffee = parseQuickTransaction("kopi 12k", "2026-12-09");
  assert.equal(coffee.categorySlug, "ngopi");
  assert.equal(coffee.amount, 12_000);

  const smoke = parseQuickTransaction("rokok 28.000", "2026-12-09");
  assert.equal(smoke.categorySlug, "rokok");
  assert.equal(smoke.amount, 28_000);

  const savings = parseQuickTransaction("transfer tabungan 200rb", "2026-12-09");
  assert.equal(savings.type, "allocation");
  assert.equal(savings.categorySlug, "tabungan-jangka-pendek");
  assert.ok(savings.uncertainFields.includes("category"));

  const parking = parseQuickTransaction("parkir 2000", "2026-12-09");
  assert.equal(parking.categorySlug, "lainnya");
  assert.ok(parking.uncertainFields.includes("category"));
});

test("batas minggu WIB berpindah dari Minggu 23:59 ke Senin 00:00", () => {
  const sundayNight = new Date("2026-12-06T16:59:59.000Z"); // 23:59:59 WIB
  const mondayMorning = new Date("2026-12-06T17:00:00.000Z"); // 00:00 WIB Senin
  assert.equal(weekStartWib(sundayNight), "2026-11-30");
  assert.equal(weekStartWib(mondayMorning), "2026-12-07");
});

test("batas mingguan mengabaikan alokasi dan transfer", () => {
  const transactions = [
    { type: "expense", amount: 100_000, transaction_date: "2026-12-07", category: { name: "Makan" } },
    { type: "allocation", amount: 200_000, transaction_date: "2026-12-08", category: { name: "Tabungan jangka pendek" } },
    { type: "transfer", amount: 50_000, transaction_date: "2026-12-09", category: { name: "Lainnya" } },
    { type: "income", amount: 300_000, transaction_date: "2026-12-09", category: { name: "Lainnya" } },
  ];
  const summary = calculateWeeklySummary(transactions, 150_000, "2026-12-09");
  assert.equal(summary.spent, 100_000);
  assert.equal(summary.remaining, 50_000);
  assert.equal(summary.exceeded, false);
});

test("laporan bulanan memisahkan alokasi dan mengecek minggu penuh yang melintasi bulan", () => {
  const transactions = [
    { id: "feb", type: "expense", amount: 400_000, transaction_date: "2026-02-28", merchant: "Pasar", category: { name: "Makan" } },
    { id: "mar-1", type: "expense", amount: 200_000, transaction_date: "2026-03-01", merchant: "Warung", category: { name: "Makan" } },
    { id: "mar-2", type: "expense", amount: 250_000, transaction_date: "2026-03-03", merchant: "Kopi", category: { name: "Ngopi" } },
    { id: "mar-save", type: "allocation", amount: 300_000, transaction_date: "2026-03-10", merchant: "", category: { name: "Tabungan jangka panjang" } },
    { id: "mar-end", type: "expense", amount: 400_000, transaction_date: "2026-03-31", merchant: "Toko", category: { name: "Lainnya" } },
    { id: "apr", type: "expense", amount: 200_000, transaction_date: "2026-04-01", merchant: "Kios", category: { name: "Lainnya" } },
  ];
  const budgets = [
    { week_start: "2026-02-23", weekly_limit: 500_000 },
    { week_start: "2026-03-02", weekly_limit: 200_000 },
    { week_start: "2026-03-30", weekly_limit: 500_000 },
  ];
  const report = buildMonthlyReport(transactions, budgets, "2026-03");
  assert.equal(report.transactions.length, 4);
  assert.equal(report.expenseTotal, 850_000);
  assert.equal(report.allocationTotal, 300_000);
  assert.equal(report.categoryTotals.Makan, 200_000);
  assert.equal(report.categoryTotals.Ngopi, 250_000);
  assert.equal(report.overBudgetWeekCount, 3);
});
