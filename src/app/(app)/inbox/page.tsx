import { InboxWorkspace } from "@/components/inbox-workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAllowedPage } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates.mjs";

export default async function InboxPage() {
  const user = await requireAllowedPage();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("inbox_item").select("id,original_text,extraction_json,received_at").eq("user_id", user.id).in("status", ["pending_confirmation", "sync_failed"]).order("created_at", { ascending: false }).limit(20);
  return <InboxWorkspace initialPending={(data ?? []) as any} today={jakartaToday()}/>;
}
