create table public.order_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  product text not null check (product in ('cv', 'bundle')),
  language text not null check (language in ('id', 'en')),
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create index order_drafts_owner on public.order_drafts(user_id, updated_at desc);

alter table public.order_drafts enable row level security;
revoke all on public.order_drafts from anon, authenticated;
grant select, insert, update, delete on public.order_drafts to authenticated;
grant all on public.order_drafts to service_role;

create policy own_order_drafts on public.order_drafts to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.orders
  add column if not exists request_id uuid,
  add column if not exists checkout_expires_at timestamptz;

create unique index if not exists orders_user_request_uniq
  on public.orders(user_id, request_id)
  where request_id is not null;
