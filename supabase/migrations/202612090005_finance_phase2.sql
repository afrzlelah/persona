-- Fase 2 keuangan: data per pengguna, integer rupiah, and private receipt storage.
alter table public.settings
  add column if not exists finance_keep_receipt boolean not null default false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'finance-receipts',
  'finance-receipts',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.category (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug),
  unique (user_id, name)
);
alter table public.category enable row level security;
grant select, insert, update, delete on table public.category to authenticated;
grant all on table public.category to service_role;
drop policy if exists "Owner manages own finance categories" on public.category;
create policy "Owner manages own finance categories" on public.category for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));

create table if not exists public."transaction" (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer', 'allocation')),
  amount bigint not null check (amount > 0),
  category_id uuid references public.category(id) on delete restrict,
  merchant text not null default '' check (length(merchant) <= 240),
  note text not null default '' check (length(note) <= 2000),
  transaction_date date not null,
  source text not null check (source in ('quick', 'receipt', 'manual')),
  image_path text,
  search_vector tsvector generated always as (
    to_tsvector('simple'::regconfig, coalesce(merchant, '') || ' ' || coalesce(note, '') || ' ' || amount::text)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (image_path is null or image_path like (user_id::text || '/%'))
);
create index if not exists finance_transaction_owner_date_idx on public."transaction"(user_id, transaction_date desc, created_at desc);
create index if not exists finance_transaction_search_idx on public."transaction" using gin(search_vector);
create index if not exists finance_transaction_duplicate_idx on public."transaction"(user_id, amount, transaction_date);
alter table public."transaction" enable row level security;
grant select, insert, update, delete on table public."transaction" to authenticated;
grant all on table public."transaction" to service_role;
drop policy if exists "Owner manages own finance transactions" on public."transaction";
create policy "Owner manages own finance transactions" on public."transaction" for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email'))
    and (category_id is null or exists (select 1 from public.category c where c.id = category_id and c.user_id = auth.uid()))
  );

create table if not exists public.weekly_budget (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  weekly_limit bigint not null check (weekly_limit >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start),
  check (extract(isodow from week_start) = 1)
);
alter table public.weekly_budget enable row level security;
grant select, insert, update, delete on table public.weekly_budget to authenticated;
grant all on table public.weekly_budget to service_role;
drop policy if exists "Owner manages own weekly finance budgets" on public.weekly_budget;
create policy "Owner manages own weekly finance budgets" on public.weekly_budget for all to authenticated
  using (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')))
  with check (auth.uid() = user_id and exists (select 1 from public.allowed_emails where email = lower(auth.jwt() ->> 'email')));
