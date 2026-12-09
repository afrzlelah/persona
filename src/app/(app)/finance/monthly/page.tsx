import { FinanceMonthlyReport } from "@/components/finance-workspace";
import { requireAllowedPage } from "@/lib/auth";

export default async function FinanceMonthlyPage() {
  await requireAllowedPage();
  return <FinanceMonthlyReport />;
}
