-- MRL Events — Supabase Database Schema & Storage Setup
-- Run this entire script once in your Supabase Dashboard -> SQL Editor -> New Query

-- 1. Events Table
create table if not exists public.events (
  id text primary key,
  title text not null,
  date text not null,
  time text not null,
  venue text not null,
  image text not null default '/assets/live-performance.png',
  selling_fast boolean not null default false,
  description text not null default '',
  about text not null default '',
  information jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Ticket Tiers Table (Early Bird, Golden Ticket, VIP, etc.)
create table if not exists public.ticket_tiers (
  id text not null,
  event_id text not null references public.events(id) on delete cascade,
  name text not null,
  price integer not null check (price >= 1),
  benefits jsonb not null default '[]'::jsonb,
  available boolean not null default true,
  sort_order integer not null default 0,
  primary key (event_id, id)
);

-- 3. Orders Table (Authoritative payment & booking records)
create table if not exists public.orders (
  transaction_id text primary key,
  event_id text not null,
  amount_in_rupees integer not null,
  customer_name text,
  customer_mobile text,
  customer_email text,
  tickets jsonb not null default '[]'::jsonb,
  status text not null default 'CREATED',
  phonepe_order_id text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Enable Row Level Security (RLS)
alter table public.events enable row level security;
alter table public.ticket_tiers enable row level security;
alter table public.orders enable row level security;

-- Public can read active events and ticket tiers
drop policy if exists "Public read active events" on public.events;
create policy "Public read active events"
  on public.events for select
  using (is_active = true);

drop policy if exists "Public read ticket tiers" on public.ticket_tiers;
create policy "Public read ticket tiers"
  on public.ticket_tiers for select
  using (true);

-- Authenticated Admins can manage events and ticket tiers
drop policy if exists "Authenticated manage events" on public.events;
create policy "Authenticated manage events"
  on public.events for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated manage ticket tiers" on public.ticket_tiers;
create policy "Authenticated manage ticket tiers"
  on public.ticket_tiers for all
  to authenticated
  using (true)
  with check (true);

-- Authenticated Admins can view orders (writes happen via service_role on backend)
drop policy if exists "Authenticated read orders" on public.orders;
create policy "Authenticated read orders"
  on public.orders for select
  to authenticated
  using (true);

-- 5. Storage Bucket for Event Cover Posters
insert into storage.buckets (id, name, public)
values ('event-posters', 'event-posters', true)
on conflict (id) do nothing;

drop policy if exists "Public read event posters" on storage.objects;
create policy "Public read event posters"
  on storage.objects for select
  using (bucket_id = 'event-posters');

drop policy if exists "Authenticated upload event posters" on storage.objects;
create policy "Authenticated upload event posters"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-posters');

drop policy if exists "Authenticated delete event posters" on storage.objects;
create policy "Authenticated delete event posters"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-posters');
