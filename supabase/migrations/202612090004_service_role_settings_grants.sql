-- Server-side Calendar/Re-learn sync reads and updates only these settings.
-- The service role remains server-only; browser roles receive no extra access.
grant select, insert, update on table public.settings to service_role;
