create table public.profile_entries (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  content jsonb not null default '{}'
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  data jsonb not null,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);
create index documents_owner_date on public.documents(user_id, updated_at desc);

create table public.templates (
  slug text not null,
  version integer not null check (version > 0),
  name text not null,
  description text not null,
  published boolean not null default true,
  premium boolean not null default false,
  settings jsonb not null default '{}',
  primary key(slug,version)
);
insert into public.templates(slug,version,name,description) values
('classic',1,'Classic ATS','Nama di tengah dan garis monokrom.'),
('starter',1,'Starter ATS','Pendidikan, proyek, dan kemampuan tampil lebih awal.'),
('modern',1,'Modern ATS','Header rata kiri dengan aksen biru.');

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index applications_owner on public.applications(user_id);

create table public.plans (
  code text primary key check (code in ('weekly','monthly')),
  price integer check(price > 0),
  exports integer not null default 10 check (exports between 0 and 1000),
  ai integer not null default 20 check (ai between 0 and 1000),
  description text not null default ''
);
insert into public.plans(code) values ('weekly'), ('monthly');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  product text not null check(product in ('cv','bundle','weekly','monthly')),
  language text not null check(language in ('id','en')),
  brief text not null default '',
  amount integer not null check(amount > 0),
  payment text not null check(payment in ('manual','gateway')),
  payment_reference text not null default '',
  paid_at timestamptz,
  status text not null default 'received' check(status in ('received','working','done')),
  checkout_url text,
  entitlement jsonb,
  delivery jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index orders_owner on public.orders(user_id);

create table public.subscriptions (
  order_id uuid primary key references public.orders on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  exports integer not null,
  ai integer not null,
  constraint subscription_period check(expires_at > starts_at)
);
create index subscriptions_owner on public.subscriptions(user_id, expires_at);

create table public.exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  path text not null,
  snapshot jsonb not null,
  credit_order uuid references public.subscriptions on delete set null,
  is_free boolean not null default false,
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  credit_order uuid references public.subscriptions on delete set null,
  created_at timestamptz not null default now()
);
create index ai_usage_owner on public.ai_usage(user_id,created_at);
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users on delete set null,
  order_id uuid references public.orders on delete set null,
  action text not null,
  created_at timestamptz not null default now()
);

alter table public.profile_entries enable row level security;
alter table public.documents enable row level security;
alter table public.templates enable row level security;
alter table public.applications enable row level security;
alter table public.plans enable row level security;
alter table public.orders enable row level security;
alter table public.subscriptions enable row level security;
alter table public.exports enable row level security;
alter table public.ai_usage enable row level security;
alter table public.audit_events enable row level security;

revoke all on public.profile_entries, public.documents, public.templates, public.applications, public.plans, public.orders, public.subscriptions, public.exports, public.ai_usage, public.audit_events from anon, authenticated;
grant select, insert, update, delete on public.profile_entries, public.documents, public.applications to authenticated;
grant select on public.templates, public.plans, public.orders, public.subscriptions, public.exports to authenticated;
grant all on public.profile_entries, public.documents, public.templates, public.applications, public.plans, public.orders, public.subscriptions, public.exports, public.ai_usage, public.audit_events to service_role;
grant usage, select on sequence public.audit_events_id_seq to service_role;

create policy own_profile on public.profile_entries to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_documents on public.documents to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_applications on public.applications to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy published_templates on public.templates for select to authenticated using (published);
create policy available_plans on public.plans for select to authenticated using (true);
create policy own_orders on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy own_subscriptions on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy own_exports on public.exports for select to authenticated using (user_id = (select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('documents','documents',false,10485760,array['application/pdf']);

create function public.finalize_export(
  p_user uuid, p_request uuid, p_path text, p_snapshot jsonb,
  p_is_owner boolean, p_premium boolean, p_free_limit integer, p_separate boolean
) returns table(export_id uuid, object_path text)
language plpgsql set search_path = '' as $$
declare
  existing record;
  active_order uuid;
  free_used integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select id, path into existing from public.exports where user_id = p_user and request_id = p_request;
  if found then
    return query select existing.id, existing.path;
    return;
  end if;

  if not p_is_owner then
    select count(*) into free_used from public.exports
    where user_id = p_user and is_free
      and (not p_separate or snapshot->>'kind' = p_snapshot->>'kind');

    if p_premium or free_used >= p_free_limit then
      select s.order_id into active_order from public.subscriptions s
      where s.user_id = p_user and s.starts_at <= now() and s.expires_at > now()
        and s.exports > (select count(*) from public.exports e where e.credit_order = s.order_id)
      order by s.expires_at limit 1;
      if not found then
        raise exception 'EXPORT_LIMIT';
      end if;
    end if;
  end if;

  return query insert into public.exports(user_id, request_id, path, snapshot, credit_order, is_free)
    values(p_user,p_request,p_path,p_snapshot,active_order,not p_is_owner and active_order is null)
    returning id, path;
end;
$$;
revoke all on function public.finalize_export(uuid,uuid,text,jsonb,boolean,boolean,integer,boolean) from public, anon, authenticated;
grant execute on function public.finalize_export(uuid,uuid,text,jsonb,boolean,boolean,integer,boolean) to service_role;

create function public.reserve_ai(p_user uuid,p_free integer) returns uuid
language plpgsql set search_path = '' as $$
declare
  subscription uuid;
  usage_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select s.order_id into subscription from public.subscriptions s
  where s.user_id = p_user and s.starts_at <= now() and s.expires_at > now()
    and s.ai > (select count(*) from public.ai_usage a where a.credit_order = s.order_id)
  order by s.expires_at limit 1;
  if subscription is null and (
    select count(*) from public.ai_usage
    where user_id=p_user and credit_order is null and created_at > now() - interval '24 hours'
  ) >= p_free then
    raise exception 'AI_LIMIT';
  end if;
  insert into public.ai_usage(user_id,credit_order) values(p_user,subscription) returning id into usage_id;
  return usage_id;
end;
$$;
revoke all on function public.reserve_ai(uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_ai(uuid,integer) to service_role;

create function public.confirm_payment(p_order uuid,p_payment text,p_actor uuid) returns void
language plpgsql set search_path = '' as $$
declare
  purchase public.orders;
  period_start timestamptz;
  period_length interval;
begin
  select * into purchase from public.orders where id=p_order and payment=p_payment for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if purchase.paid_at is not null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(purchase.user_id::text,0));
  if purchase.product in ('weekly','monthly') then
    if purchase.entitlement is null then raise exception 'PLAN_NOT_AVAILABLE'; end if;
    period_length := case when purchase.product='weekly' then interval '7 days' else interval '1 month' end;
    select greatest(now(),coalesce(max(expires_at),now())) into period_start
      from public.subscriptions where user_id=purchase.user_id;
    insert into public.subscriptions(order_id,user_id,starts_at,expires_at,exports,ai)
      values(purchase.id,purchase.user_id,period_start,period_start+period_length,(purchase.entitlement->>'exports')::integer,(purchase.entitlement->>'ai')::integer);
  end if;
  update public.orders set paid_at=now(),
    status=case when purchase.product in ('weekly','monthly') then 'done' else status end where id=p_order;
  insert into public.audit_events(actor_id,order_id,action) values(p_actor,p_order,'payment_confirmed');
end;
$$;
revoke all on function public.confirm_payment(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid,text,uuid) to service_role;
