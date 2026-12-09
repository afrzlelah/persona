import { InboxWorkspace } from "@/components/inbox-workspace";
import { requireAllowedPage } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates.mjs";

export default async function InboxPage() {
  await requireAllowedPage();
  return <InboxWorkspace initialPending={[]} today={jakartaToday()}/>;
}
