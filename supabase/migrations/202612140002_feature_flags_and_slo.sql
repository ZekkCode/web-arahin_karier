-- Sprint 10: Runtime Feature Flags & Canary Rollout Control Plane
-- Safe, additive, idempotent migration (run after 202612140001_order_engine_hardening.sql)
-- Zero-Trust RLS: strictly server-managed via service_role

create table if not exists public.feature_flags (
  key text primary key check (key ~ '^[a-z0-9_]{3,48}$'),
  label_id text not null,
  label_en text not null,
  description_id text not null default '',
  enabled boolean not null default true,
  rollout_percent integer not null default 100 check (rollout_percent between 0 and 100),
  updated_at timestamptz not null default now()
);

alter table public.feature_flags enable row level security;

revoke all on public.feature_flags from anon, authenticated;
grant all on public.feature_flags to service_role;

insert into public.feature_flags (key, label_id, label_en, description_id, enabled, rollout_percent)
values
  (
    'order_form_open',
    'Terima Pesanan Jasa CV (/order-form)',
    'Accept CV Service Orders (/order-form)',
    'Kill switch darurat untuk menunda sementara order baru tanpa redeploy bila antrean penuh.',
    true,
    100
  ),
  (
    'ai_polish_enabled',
    'Fitur AI Poles & Sesuaikan CV',
    'AI Polish & Tailor Feature',
    'Saklar on/off atau canary % untuk fitur bantuan AI di Workspace Editor.',
    true,
    100
  ),
  (
    'pdf_export_enabled',
    'Ekspor PDF A4 Workspace',
    'Workspace A4 PDF Export',
    'Saklar on/off ekspor PDF A4 saat sedang maintenance worker.',
    true,
    100
  ),
  (
    'promo_popup_enabled',
    'Pop-up Promo Beranda',
    'Homepage Promo Popup',
    'Saklar cepat mematikan sementara pop-up promo tanpa menghapus konten CMS.',
    true,
    100
  ),
  (
    'canary_new_checkout',
    'Canary Eksperimen Checkout Baru',
    'Canary New Checkout Experiment',
    'Contoh flag Canary Deployment bertahap (10% -> 50% -> 100%) berdasarkan hash deterministik.',
    false,
    10
  )
on conflict (key) do nothing;
