-- Additive Promo Vouchers & Public Order Tracking migration
-- Safe to run on top of 202611240001_init.sql .. 202612050003_pricing_promos.sql

create table if not exists public.promo_vouchers (
  code text primary key check (code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value integer not null check (discount_value > 0),
  min_amount integer not null default 0 check (min_amount >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  applies_to text not null default 'all' check (applies_to in ('all', 'plans', 'services')),
  active boolean not null default true,
  expires_at timestamptz,
  note_id text not null default '',
  note_en text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.promo_vouchers enable row level security;

revoke all on public.promo_vouchers from anon, authenticated;
grant select on public.promo_vouchers to anon, authenticated;
grant all on public.promo_vouchers to service_role;

drop policy if exists promo_vouchers_public_read on public.promo_vouchers;
create policy promo_vouchers_public_read on public.promo_vouchers
  for select
  using (active = true and (expires_at is null or expires_at > now()));

insert into public.promo_vouchers (
  code,
  discount_type,
  discount_value,
  min_amount,
  max_uses,
  applies_to,
  active,
  note_id,
  note_en
) values
  (
    'LAUNCH20',
    'percent',
    20,
    10000,
    500,
    'all',
    true,
    'Promo peluncuran: hemat 20% untuk semua paket Editor & Jasa CV.',
    'Launch promo: save 20% on all Editor plans and CV services.'
  ),
  (
    'FRESHGRAD',
    'fixed',
    5000,
    15000,
    300,
    'all',
    true,
    'Khusus fresh graduate: potongan langsung Rp5.000 (min. transaksi Rp15.000).',
    'Fresh graduate special: instant Rp5,000 off (min. Rp15,000 spend).'
  )
on conflict (code) do nothing;

alter table public.orders
  add column if not exists tracking_code text,
  add column if not exists tracking_stage text not null default 'queued'
    check (tracking_stage in ('queued', 'drafting', 'qa', 'ready')),
  add column if not exists estimated_done_at text not null default '',
  add column if not exists client_alias text not null default '',
  add column if not exists tracking_note_id text not null default '',
  add column if not exists tracking_note_en text not null default '',
  add column if not exists voucher_code text,
  add column if not exists discount_amount integer not null default 0 check (discount_amount >= 0);

create unique index if not exists orders_tracking_code_unique_idx
  on public.orders (tracking_code)
  where tracking_code is not null;
