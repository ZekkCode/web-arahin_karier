-- Guest CV Intake (/order-form + Google Form) & Public Order Tracking table
-- Safe, additive, idempotent migration (run after 202612050004_vouchers_and_tracking.sql)

create table if not exists public.cv_intake_submissions (
  tracking_code text primary key check (tracking_code ~ '^[A-Z0-9-]{4,24}$'),
  source text not null default 'web' check (source in ('web', 'google_form', 'admin')),
  mode text not null default 'full' check (mode in ('quick', 'full')),
  service_product text not null default 'bundle' check (service_product in ('cv', 'bundle', 'review', 'linkedin')),
  product_name_id text not null default 'Paket CV + Surat Lamaran',
  product_name_en text not null default 'CV + Cover Letter Bundle',
  client_name text not null default '',
  client_alias text not null default 'K***n',
  phone text not null default '',
  email text not null default '',
  target_role text not null default '',
  stage text not null default 'queued' check (stage in ('queued', 'drafting', 'qa', 'ready')),
  estimated_done_at text not null default '1-2 hari kerja',
  note_id text not null default '',
  note_en text not null default '',
  payload jsonb not null default '{}'::jsonb,
  wa_summary text not null default '',
  sheet_synced boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cv_intake_submissions_updated_idx
  on public.cv_intake_submissions (updated_at desc);

alter table public.cv_intake_submissions enable row level security;

revoke all on public.cv_intake_submissions from anon, authenticated;
grant all on public.cv_intake_submissions to service_role;

-- Strictly server-side access via service_role (no anon/authenticated direct SELECT policy)
-- Public tracking (/api/track) projects only privacy-masked columns; full A-N intake stays Admin-only.
