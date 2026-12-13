create table if not exists public.impact_records (
  id uuid primary key default gen_random_uuid(),
  role_title text not null check (char_length(role_title) between 2 and 120),
  service_type text not null check (service_type in ('cv', 'bundle', 'review')),
  docs_count integer not null default 1 check (docs_count between 1 and 10),
  outcome text not null default '' check (char_length(outcome) <= 160),
  helped_at date not null default current_date,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists impact_records_pub_date
  on public.impact_records(published, helped_at desc, created_at desc);

create table if not exists public.impact_metrics (
  id integer primary key check (id = 1),
  extra_helped_clients integer not null default 0 check (extra_helped_clients between 0 and 100000),
  extra_documents integer not null default 0 check (extra_documents between 0 and 500000),
  interview_rate_note text not null default '' check (char_length(interview_rate_note) <= 120),
  updated_at timestamptz not null default now()
);
insert into public.impact_metrics (id) values (1) on conflict do nothing;

alter table public.impact_records enable row level security;
alter table public.impact_metrics enable row level security;

revoke all on public.impact_records, public.impact_metrics from anon, authenticated;
grant all on public.impact_records, public.impact_metrics to service_role;
