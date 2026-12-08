-- Let signed-in app requests reach these tables through Supabase's Data API.
-- Row Level Security policies on each table still restrict access to the owner.
grant select, insert, update, delete on table public.inbox_item to authenticated;
grant select, insert, update, delete on table public.agenda_item to authenticated;
grant select, insert, update, delete on table public.reminder_rule to authenticated;
grant select, insert, update, delete on table public.settings to authenticated;
