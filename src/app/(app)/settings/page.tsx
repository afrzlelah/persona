import { ReminderSettings } from "@/components/reminder-settings";
import { requireAllowedPage } from "@/lib/auth";
import { isCalendarConnected } from "@/lib/calendar";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireAllowedPage();
  const connected = await isCalendarConnected(user.id);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("settings").select("google_calendar_email").eq("user_id", user.id).maybeSingle();
  const params = await searchParams;
  return <><header className="page-header"><div><p className="eyebrow">PENGATURAN</p><h1>Atur ritmemu.</h1><p className="muted">Pilih bagaimana agenda datang mengingatkanmu.</p></div></header>{params.error && <div className="notice error-notice">{decodeURIComponent(params.error)}</div>}<ReminderSettings connected={connected} googleEmail={data?.google_calendar_email}/></>;
}
