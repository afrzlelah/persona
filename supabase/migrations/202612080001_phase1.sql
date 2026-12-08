create extension if not exists pgcrypto;

create table if not exists public.allowed_emails (
  singleton boolean primary key default true check (singleton),
  email text not null unique check (email = lower(email))
);
alter table public.allowed_emails enable row level security;
grant select on public.allowed_emails to authenticated;
drop policy if exists "User can check own allowlist entry" on public.allowed_emails;
create policy "User can check own allowlist entry" on public.allowed_emails
  for select to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

create table if not exists public.inbox_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  original_text text not null,
  received_at timestamptz not null default now(),
  extraction_json jsonb not null default '{"schedules":[]}'::jsonb,
  status text not null default 'processing' check (status in ('processing', 'pending_confirmation', 'approved', 'rejected', 'processing_failed', 'sync_failed')),
  created_at timestamptz not null default now()
);
alter table public.inbox_item enable row level security;
create policy "Owner manages own inbox" on public.inbox_item for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.agenda_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  inbox_item_id uuid references public.inbox_item(id) on delete set null,
  source_index smallint not null default 0,
  type text not null check (type in ('rapat_acara', 'tugas_kuliah', 'lomba_deadline')),
  title text not null,
  start_date date not null,
  starts_at timestamptz,
  ends_at timestamptz,
  is_all_day boolean not null default true,
  location text not null default '',
  notes text not null default '',
  google_event_id text,
  google_reminder_event_ids text[] not null default '{}',
  status text not null default 'pending_sync' check (status in ('pending_sync', 'scheduled', 'sync_failed')),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists agenda_item_inbox_source_idx on public.agenda_item(inbox_item_id, source_index) where inbox_item_id is not null;
alter table public.agenda_item enable row level security;
create policy "Owner manages own agenda" on public.agenda_item for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.reminder_rule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('rapat_acara', 'tugas_kuliah', 'lomba_deadline')),
  rules jsonb not null default '[]'::jsonb,
  unique(user_id, type)
);
alter table public.reminder_rule enable row level security;
create policy "Owner manages own reminder rules" on public.reminder_rule for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'Asia/Jakarta',
  google_calendar_email text,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
create policy "Owner manages own settings" on public.settings for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

-- OAuth refresh tokens are encrypted by the server before insertion. No browser role can read this table.
create table if not exists public.google_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_email text not null,
  refresh_token_encrypted text not null,
  updated_at timestamptz not null default now()
);
alter table public.google_credentials enable row level security;
revoke all on public.google_credentials from anon, authenticated;
grant all on public.google_credentials to service_role;
