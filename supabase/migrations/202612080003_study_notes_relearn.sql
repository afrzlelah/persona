-- Private, permanent source images for study notes. No browser policies are added;
-- the server issues short-lived signed upload and download URLs after auth checks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-notes',
  'study-notes',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.settings
  add column if not exists study_intervals jsonb not null default '[1,3,7,14,30]'::jsonb,
  add column if not exists relearn_time time not null default '19:00',
  add column if not exists relearn_calendar_id text;
alter table public.settings drop constraint if exists settings_study_intervals_array_check;
alter table public.settings add constraint settings_study_intervals_array_check
  check (jsonb_typeof(study_intervals) = 'array');

create table if not exists public.note (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 240),
  subject text not null default '' check (length(subject) <= 240),
  note_date date not null,
  original_path text,
  transcription text not null default '',
  search_vector tsvector generated always as (
    to_tsvector('simple'::regconfig, coalesce(title, '') || ' ' || coalesce(subject, '') || ' ' || coalesce(transcription, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (original_path is null or original_path like (user_id::text || '/%'))
);
create index if not exists note_search_vector_idx on public.note using gin(search_vector);
create index if not exists note_owner_date_idx on public.note(user_id, note_date desc);
alter table public.note enable row level security;
grant select, insert, update, delete on table public.note to authenticated;
grant all on table public.note to service_role;
drop policy if exists "Owner manages own notes" on public.note;
create policy "Owner manages own notes" on public.note for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.recall_card (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.note(id) on delete cascade,
  question text not null check (length(trim(question)) between 1 and 1000),
  origin text not null check (origin in ('self', 'ai')),
  stage smallint not null default 1 check (stage between 1 and 30),
  next_due date not null,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recall_card_due_idx on public.recall_card(user_id, next_due, created_at);
create index if not exists recall_card_note_idx on public.recall_card(user_id, note_id);
alter table public.recall_card enable row level security;
grant select, insert, update, delete on table public.recall_card to authenticated;
grant all on table public.recall_card to service_role;
drop policy if exists "Owner manages own recall cards" on public.recall_card;
create policy "Owner manages own recall cards" on public.recall_card for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (
    select 1 from public.note n where n.id = note_id and n.user_id = auth.uid()
  ) and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.review_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.recall_card(id) on delete cascade,
  reviewed_at timestamptz not null default now(),
  result text not null check (result in ('remembered', 'forgot')),
  stage_before smallint not null,
  stage_after smallint not null,
  next_due_after date not null
);
create index if not exists review_log_owner_time_idx on public.review_log(user_id, reviewed_at desc);
alter table public.review_log enable row level security;
grant select, insert on table public.review_log to authenticated;
grant all on table public.review_log to service_role;
drop policy if exists "Owner reads review logs" on public.review_log;
create policy "Owner reads review logs" on public.review_log for select to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));
drop policy if exists "Owner inserts review logs for own cards" on public.review_log;
create policy "Owner inserts review logs for own cards" on public.review_log for insert to authenticated
  with check (auth.uid() = user_id and exists (
    select 1 from public.recall_card c where c.id = card_id and c.user_id = auth.uid()
  ) and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public.relearn_daily_event (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_date date not null,
  event_id text not null,
  due_count integer not null check (due_count > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_date)
);
alter table public.relearn_daily_event enable row level security;
revoke all on table public.relearn_daily_event from anon, authenticated;
grant all on table public.relearn_daily_event to service_role;
