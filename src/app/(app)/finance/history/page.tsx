import { FinanceHistory } from "@/components/finance-workspace";
import { requireAllowedPage } from "@/lib/auth";

export default async function FinanceHistoryPage() {
  await requireAllowedPage();
  return <FinanceHistory />;
}
