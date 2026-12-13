-- Private Admin Integration Settings (Google Form, Spreadsheet, Apps Script & Webhook)
-- Safe, additive, idempotent migration (run after 202612100001_cv_intake_and_public_tracking.sql)

create table if not exists public.admin_integration_settings (
  id integer primary key default 1 check (id = 1),
  google_account_email text not null default '',
  google_sheet_url text not null default '',
  google_form_public_url text not null default '',
  google_form_edit_url text not null default '',
  google_apps_script_url text not null default '',
  google_webhook_url text not null default '',
  google_webhook_secret text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.admin_integration_settings enable row level security;

revoke all on public.admin_integration_settings from anon, authenticated;
grant all on public.admin_integration_settings to service_role;

insert into public.admin_integration_settings (id)
values (1)
on conflict (id) do nothing;
