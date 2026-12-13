-- Multi-role admin RBAC & CMS tables for Arahin Karier

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  role text not null check (role in ('owner', 'editor', 'staff')),
  invited_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admin_roles_role_idx on public.admin_roles(role);

create table if not exists public.cms_testimonials (
  id uuid primary key default gen_random_uuid(),
  initials text not null check (char_length(initials) between 1 and 4),
  name text not null check (char_length(name) between 2 and 80),
  role_id text not null check (char_length(role_id) between 2 and 120),
  role_en text not null check (char_length(role_en) between 2 and 120),
  service_id text not null check (char_length(service_id) between 2 and 80),
  service_en text not null check (char_length(service_en) between 2 and 80),
  quote_id text not null check (char_length(quote_id) between 10 and 600),
  quote_en text not null check (char_length(quote_en) between 10 and 600),
  channel text not null default 'wa' check (channel in ('wa', 'editor')),
  sort_order integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists cms_testimonials_pub_sort
  on public.cms_testimonials(published, sort_order asc, updated_at desc);

create table if not exists public.cms_faqs (
  id uuid primary key default gen_random_uuid(),
  question_id text not null check (char_length(question_id) between 5 and 240),
  question_en text not null check (char_length(question_en) between 5 and 240),
  answer_id text not null check (char_length(answer_id) between 5 and 1200),
  answer_en text not null check (char_length(answer_en) between 5 and 1200),
  sort_order integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists cms_faqs_pub_sort
  on public.cms_faqs(published, sort_order asc, updated_at desc);

create table if not exists public.cms_services (
  product text primary key check (product in ('cv', 'bundle', 'review', 'linkedin')),
  name_id text not null check (char_length(name_id) between 2 and 120),
  name_en text not null check (char_length(name_en) between 2 and 120),
  price integer not null check (price between 0 and 10000000),
  is_starting_price boolean not null default false,
  deliverable_id text not null check (char_length(deliverable_id) between 4 and 320),
  deliverable_en text not null check (char_length(deliverable_en) between 4 and 320),
  languages_id text not null check (char_length(languages_id) between 2 and 160),
  languages_en text not null check (char_length(languages_en) between 2 and 160),
  cta_id text not null check (char_length(cta_id) between 2 and 80),
  cta_en text not null check (char_length(cta_en) between 2 and 80),
  preview_image text not null check (char_length(preview_image) between 4 and 320),
  sort_order integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.cms_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  logo_url text not null check (char_length(logo_url) between 4 and 320),
  row_group text not null default 'top' check (row_group in ('top', 'bottom')),
  width integer not null default 110 check (width between 24 and 320),
  height integer not null default 32 check (height between 16 and 120),
  is_tall boolean not null default false,
  sort_order integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists cms_companies_pub_row
  on public.cms_companies(published, row_group, sort_order asc);

create table if not exists public.cms_site_settings (
  id integer primary key check (id = 1),
  whatsapp_number text not null default '62881081772005' check (char_length(whatsapp_number) between 8 and 24),
  service_estimate text not null default '' check (char_length(service_estimate) <= 120),
  hero_title_id text not null default 'Siapkan CV, surat lamaran, dan langkah kariermu.',
  hero_title_en text not null default 'Prepare your CV, cover letter, and next career step.',
  closing_title_id text not null default 'Siap kirim lamaran berikutnya?',
  closing_title_en text not null default 'Ready to send your next application?',
  closing_lead_id text not null default 'Mulai gratis 2 ekspor PDF di editor atau pesan langsung via WhatsApp.',
  closing_lead_en text not null default 'Start with 2 free PDF exports or order directly via WhatsApp.',
  footer_desc_id text not null default 'Editor CV ATS, surat lamaran, dan jasa penulisan karier siap kirim. Bagian dari ekosistem ZekkTech oleh Zakaria Mujur Prasetyo di Mojokerto, Indonesia.',
  footer_desc_en text not null default 'ATS CV editor, cover letters, and ready-to-send career services. Part of the ZekkTech ecosystem by Zakaria Mujur Prasetyo in Mojokerto, Indonesia.',
  footer_tagline_id text not null default 'Arahkan Langkah Kariermu.',
  footer_tagline_en text not null default 'Direct Your Career Forward.',
  updated_at timestamptz not null default now()
);

alter table public.audit_events
  add column if not exists entity_type text,
  add column if not exists entity_id text,
  add column if not exists metadata jsonb not null default '{}';

alter table public.admin_roles enable row level security;
alter table public.cms_testimonials enable row level security;
alter table public.cms_faqs enable row level security;
alter table public.cms_services enable row level security;
alter table public.cms_companies enable row level security;
alter table public.cms_site_settings enable row level security;

revoke all on
  public.admin_roles,
  public.cms_testimonials,
  public.cms_faqs,
  public.cms_services,
  public.cms_companies,
  public.cms_site_settings
from anon, authenticated;

grant all on
  public.admin_roles,
  public.cms_testimonials,
  public.cms_faqs,
  public.cms_services,
  public.cms_companies,
  public.cms_site_settings
to service_role;

-- Public bucket for CMS logos and service preview images (2 MB max)
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
select
  'cms-assets',
  'cms-assets',
  true,
  2097152,
  array['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml']
where not exists (select 1 from storage.buckets where id = 'cms-assets');

-- Seed default singleton settings
insert into public.cms_site_settings (id) values (1) on conflict do nothing;

-- Seed default 4 career services
insert into public.cms_services (
  product, name_id, name_en, price, is_starting_price,
  deliverable_id, deliverable_en, languages_id, languages_en,
  cta_id, cta_en, preview_image, sort_order, published
) values
  (
    'cv', 'CV PDF', 'CV PDF', 10000, false,
    '1 file CV ATS format PDF A4 siap kirim',
    '1 ATS-ready A4 CV PDF ready to send',
    'Pilihan bahasa Indonesia atau English',
    'Indonesian or English output',
    'Pesan CV PDF', 'Order CV PDF',
    '/assets/service-preview-cv.webp', 1, true
  ),
  (
    'bundle', 'CV + Surat Lamaran', 'CV + Cover Letter', 15000, true,
    'CV ATS PDF + surat lamaran + draf email lamaran HRD sepaket',
    'ATS CV PDF + cover letter + ready-to-send HR application email',
    'Pilihan bahasa Indonesia atau English',
    'Indonesian or English output',
    'Pesan CV + Surat Lamaran', 'Order CV + Cover Letter',
    '/assets/service-preview-bundle.webp', 2, true
  ),
  (
    'review', 'Review & Bedah CV ATS', 'ATS CV Review & Audit', 10000, false,
    'Audit tertulis poin lemah CV, struktur ATS, dan daftar perbaikan',
    'Written audit of weak bullet points, ATS layout, and action items',
    'Catatan review dalam bahasa ID atau EN',
    'Review feedback in ID or EN',
    'Pesan Review CV', 'Order CV Review',
    '/assets/service-preview-review.webp', 3, true
  ),
  (
    'linkedin', 'Rebranding LinkedIn', 'LinkedIn Makeover', 20000, true,
    'Optimasi Headline, bagian About/Tentang, dan kata kunci perekrut',
    'Headline, About summary, and recruiter-searchable keywords rewrite',
    'Profil LinkedIn bahasa Indonesia atau English',
    'Indonesian or English LinkedIn copy',
    'Pesan Rebranding LinkedIn', 'Order LinkedIn Makeover',
    '/assets/service-preview-linkedin.webp', 4, true
  )
on conflict (product) do nothing;
