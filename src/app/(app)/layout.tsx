import { requireAllowedPage } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export default async function PrivateLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAllowedPage();
  return <AppShell email={user.email || "akun Google"}>{children}</AppShell>;
}
