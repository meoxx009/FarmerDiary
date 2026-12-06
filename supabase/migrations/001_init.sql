-- FarmerDiary initial Supabase schema and Row-Level Security (RLS)
-- Idempotent migration: safe to re-run in Supabase SQL Editor.
-- Farm diary entries and crop logs remain local-first on the device.

-- 1. public.profiles (identity & consent only)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  language text check (language in ('hi', 'en')) default 'hi',
  state text,
  district text,
  consent_at timestamptz,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 2. public.mandi_prices (daily mandi market snapshots; written only by service role)
create table if not exists public.mandi_prices (
  id bigint generated always as identity primary key,
  state text not null,
  district text,
  market text not null,
  commodity text not null,
  variety text,
  grade text,
  arrival_date date not null,
  min_price numeric check (min_price is null or min_price >= 0),
  max_price numeric check (max_price is null or max_price >= 0),
  modal_price numeric check (modal_price is null or modal_price >= 0),
  unit text,
  fetched_at timestamptz default now(),
  unique (state, district, market, commodity, variety, arrival_date)
);

create index if not exists mandi_prices_commodity_state_date_idx
  on public.mandi_prices (commodity, state, arrival_date desc);

create index if not exists mandi_prices_arrival_date_idx
  on public.mandi_prices (arrival_date desc);

alter table public.mandi_prices enable row level security;

drop policy if exists "mandi_prices_select_public" on public.mandi_prices;
create policy "mandi_prices_select_public"
  on public.mandi_prices
  for select
  to anon, authenticated
  using (true);

-- 3. public.warehouse_enquiries (enquiry-only MVP; no booking or payment)
create table if not exists public.warehouse_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  warehouse_ref text not null,
  crop text,
  quantity_qtl numeric check (quantity_qtl > 0),
  message text check (char_length(message) <= 500),
  phone text,
  created_at timestamptz default now()
);

alter table public.warehouse_enquiries enable row level security;

drop policy if exists "warehouse_enquiries_select_own" on public.warehouse_enquiries;
create policy "warehouse_enquiries_select_own"
  on public.warehouse_enquiries
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "warehouse_enquiries_insert_own" on public.warehouse_enquiries;
create policy "warehouse_enquiries_insert_own"
  on public.warehouse_enquiries
  for insert
  to authenticated
  with check (user_id = auth.uid());

-- 4. public.ai_usage (per-user AI rate limiting; inserts via server service role only)
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chat', 'disease', 'planner')),
  created_at timestamptz default now()
);

create index if not exists ai_usage_user_kind_created_idx
  on public.ai_usage (user_id, kind, created_at desc);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage;
create policy "ai_usage_select_own"
  on public.ai_usage
  for select
  to authenticated
  using (user_id = auth.uid());

-- 5. Signup trigger: automatically create a public.profiles row for new auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
