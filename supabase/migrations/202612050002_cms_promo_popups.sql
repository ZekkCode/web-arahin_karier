-- Recurring Promo Popup templates manageable via Admin CMS CRUD
-- Supports multiple active 4:5 poster popups rotating in sequence every N minutes (default 5 min)

create table if not exists public.cms_promo_popups (
  id uuid primary key default gen_random_uuid(),
  badge_id text not null default 'Promo Jasa CV ATS' check (char_length(badge_id) between 2 and 60),
  badge_en text not null default 'ATS CV Service Promo' check (char_length(badge_en) between 2 and 60),
  title_id text not null check (char_length(title_id) between 4 and 140),
  title_en text not null check (char_length(title_en) between 4 and 140),
  description_id text not null check (char_length(description_id) between 8 and 420),
  description_en text not null check (char_length(description_en) between 8 and 420),
  cta_label_id text not null check (char_length(cta_label_id) between 2 and 80),
  cta_label_en text not null check (char_length(cta_label_en) between 2 and 80),
  cta_href text not null check (char_length(cta_href) between 1 and 500),
  image_url text not null default '/assets/service-preview-bundle.webp' check (char_length(image_url) <= 320),
  interval_minutes integer not null default 5 check (interval_minutes between 1 and 1440),
  open_in_new_tab boolean not null default true,
  sort_order integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists cms_promo_popups_pub_sort
  on public.cms_promo_popups(published, sort_order asc, updated_at desc);

alter table public.cms_promo_popups enable row level security;

revoke all on public.cms_promo_popups from anon, authenticated;
grant all on public.cms_promo_popups to service_role;

-- Seed 2 rotating 4:5 promo popups (every 5 minutes, alternating Poster #1 and Poster #2)
insert into public.cms_promo_popups (
  id,
  badge_id, badge_en,
  title_id, title_en,
  description_id, description_en,
  cta_label_id, cta_label_en,
  cta_href,
  image_url,
  interval_minutes,
  open_in_new_tab,
  sort_order,
  published
) values
  (
    '00000000-0000-4000-8000-400000000001',
    'Jasa CV ATS Siap Kirim',
    'Ready-to-Send ATS CV',
    'Poster Promo 1: Pesan Jasa CV ATS via WhatsApp',
    'Promo Poster 1: Order ATS CV Service on WhatsApp',
    'Kirim catatan pengalamanmu lewat WhatsApp, kami bantu susun CV ATS A4 siap kirim mulai Rp10.000.',
    'Send your experience notes on WhatsApp and we will format an A4 ATS-ready CV starting from Rp10.000.',
    'Pesan Jasa CV via WhatsApp',
    'Order CV Service on WhatsApp',
    'https://wa.me/62881081772005?text=Halo%20Kak%2C%20saya%20mau%20pesan%20jasa%20pembuatan%20CV%20ATS%20Arahin%20Karier.',
    '/assets/service-preview-bundle.webp',
    5,
    true,
    1,
    true
  ),
  (
    '00000000-0000-4000-8000-400000000002',
    'Paket CV + Surat Lamaran',
    'CV + Cover Letter Bundle',
    'Poster Promo 2: Bundel CV ATS + Surat Lamaran HRD',
    'Promo Poster 2: ATS CV + Cover Letter Bundle',
    'Paket lengkap CV ATS, surat lamaran, dan draf email HRD siap kirim mulai Rp15.000 lewat WhatsApp.',
    'Complete ATS CV, cover letter, and HR email draft bundle starting from Rp15.000 via WhatsApp.',
    'Pesan Bundel via WhatsApp',
    'Order Bundle on WhatsApp',
    'https://wa.me/62881081772005?text=Halo%20Kak%2C%20saya%20mau%20pesan%20paket%20CV%20ATS%20%2B%20Surat%20Lamaran%20Arahin%20Karier.',
    '/assets/service-preview-cv.webp',
    5,
    true,
    2,
    true
  )
on conflict (id) do nothing;
