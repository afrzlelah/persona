import { FinanceDashboard } from "@/components/finance-workspace";
import { requireAllowedPage } from "@/lib/auth";

export default async function FinancePage() {
  await requireAllowedPage();
  return <FinanceDashboard />;
}
