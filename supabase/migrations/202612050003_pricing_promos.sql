-- Additive promotional pricing & badge columns for Editor Plans and Jasa CV Services
-- Safe to run on top of 202611240001_init.sql and 202612050001_cms_and_admin_roles.sql

alter table public.plans
  add column if not exists compare_at_price integer check (compare_at_price is null or compare_at_price > 0),
  add column if not exists badge_id text not null default '',
  add column if not exists badge_en text not null default '';

update public.plans
set
  price = coalesce(price, 15000),
  compare_at_price = coalesce(compare_at_price, 25000),
  exports = case when exports = 0 then 10 else exports end,
  ai = case when ai = 0 then 20 else ai end,
  description = case when description = '' then 'Cocok untuk sprint melamar kerja 7 hari.' else description end,
  badge_id = case when badge_id = '' then 'Hemat 40%' else badge_id end,
  badge_en = case when badge_en = '' then 'Save 40%' else badge_en end
where code = 'weekly';

update public.plans
set
  price = coalesce(price, 39000),
  compare_at_price = coalesce(compare_at_price, 69000),
  exports = case when exports = 0 then 35 else exports end,
  ai = case when ai = 0 then 80 else ai end,
  description = case when description = '' then 'Akses penuh 30 hari untuk lamar banyak lowongan.' else description end,
  badge_id = case when badge_id = '' then 'Paling Populer' else badge_id end,
  badge_en = case when badge_en = '' then 'Most Popular' else badge_en end
where code = 'monthly';

alter table public.cms_services
  add column if not exists compare_at_price integer check (compare_at_price is null or compare_at_price >= 0),
  add column if not exists badge_id text not null default '',
  add column if not exists badge_en text not null default '',
  add column if not exists highlight boolean not null default false;

update public.cms_services
set
  compare_at_price = coalesce(compare_at_price, 20000),
  badge_id = case when badge_id = '' then 'Hemat 50%' else badge_id end,
  badge_en = case when badge_en = '' then 'Save 50%' else badge_en end
where product = 'cv';

update public.cms_services
set
  compare_at_price = coalesce(compare_at_price, 30000),
  badge_id = case when badge_id = '' then 'Paling Laris' else badge_id end,
  badge_en = case when badge_en = '' then 'Best Seller' else badge_en end,
  highlight = true
where product = 'bundle';

update public.cms_services
set
  compare_at_price = coalesce(compare_at_price, 20000),
  badge_id = case when badge_id = '' then 'Cepat' else badge_id end,
  badge_en = case when badge_en = '' then 'Fast' else badge_en end
where product = 'review';

update public.cms_services
set
  compare_at_price = coalesce(compare_at_price, 35000),
  badge_id = case when badge_id = '' then 'Profil HRD' else badge_id end,
  badge_en = case when badge_en = '' then 'Recruiter Ready' else badge_en end
where product = 'linkedin';
