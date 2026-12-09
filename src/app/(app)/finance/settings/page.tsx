import { FinanceSettings } from "@/components/finance-workspace";
import { requireAllowedPage } from "@/lib/auth";

export default async function FinanceSettingsPage() {
  await requireAllowedPage();
  return <FinanceSettings />;
}
