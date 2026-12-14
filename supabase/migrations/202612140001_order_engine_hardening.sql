-- Sprint 9: Startup-Grade Live Order Backend Hardening
-- Safe, additive, idempotent migration (run after 202612130002_manual_payment_setting.sql)
-- Adds:
-- 1. Partial Index on cv_intake_submissions for sub-millisecond Outbox Sheet retry queries
-- 2. Partial Index on unpaid expiring orders for TTL sweeper
-- 3. Atomic Compare-And-Swap RPC `claim_promo_voucher` (eliminates TOCTOU race condition)
-- 4. Compensating Saga RPC `release_promo_voucher` (restores quota on failed/expired checkout)
-- 5. Scheduled TTL Sweeper RPC `sweep_expired_orders` (expires unpaid >24h orders & restores vouchers)

create index if not exists cv_intake_pending_sheet_idx
  on public.cv_intake_submissions (created_at asc)
  where sheet_synced = false;

create index if not exists orders_unpaid_expiry_idx
  on public.orders (checkout_expires_at asc)
  where paid_at is null and checkout_expires_at is not null;

create or replace function public.claim_promo_voucher(p_code text)
returns table (
  code text,
  used_count integer,
  max_uses integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.promo_vouchers as v
  set
    used_count = v.used_count + 1,
    updated_at = now()
  where v.code = upper(trim(p_code))
    and v.active = true
    and (v.expires_at is null or v.expires_at > now())
    and (v.max_uses is null or v.used_count < v.max_uses)
  returning v.code, v.used_count, v.max_uses;
end;
$$;

create or replace function public.release_promo_voucher(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer;
begin
  update public.promo_vouchers
  set
    used_count = greatest(0, used_count - 1),
    updated_at = now()
  where code = upper(trim(p_code))
    and used_count > 0;
  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

create or replace function public.sweep_expired_orders(p_limit integer default 50)
returns table (
  swept_count integer,
  released_vouchers integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_swept integer := 0;
  v_released integer := 0;
  v_safe_limit integer := greatest(1, least(200, coalesce(p_limit, 50)));
begin
  for v_row in
    select o.id, o.voucher_code
    from public.orders as o
    where o.paid_at is null
      and o.status = 'received'
      and o.checkout_expires_at is not null
      and o.checkout_expires_at < now()
    order by o.checkout_expires_at asc
    limit v_safe_limit
    for update skip locked
  loop
    update public.orders
    set
      checkout_url = null,
      checkout_expires_at = null,
      tracking_note_id = case
        when tracking_note_id = '' then 'Pembayaran kedaluwarsa (>24 jam)'
        else tracking_note_id
      end,
      tracking_note_en = case
        when tracking_note_en = '' then 'Payment expired (>24h)'
        else tracking_note_en
      end
    where id = v_row.id;

    v_swept := v_swept + 1;

    if v_row.voucher_code is not null and trim(v_row.voucher_code) <> '' then
      if public.release_promo_voucher(v_row.voucher_code) then
        v_released := v_released + 1;
      end if;
    end if;
  end loop;

  return query select v_swept, v_released;
end;
$$;

revoke all on function public.claim_promo_voucher(text) from public, anon, authenticated;
grant execute on function public.claim_promo_voucher(text) to service_role;

revoke all on function public.release_promo_voucher(text) from public, anon, authenticated;
grant execute on function public.release_promo_voucher(text) to service_role;

revoke all on function public.sweep_expired_orders(integer) from public, anon, authenticated;
grant execute on function public.sweep_expired_orders(integer) to service_role;
