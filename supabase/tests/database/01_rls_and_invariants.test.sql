begin;
select plan(24);

-- Seed isolated fixture accounts without resetting existing personal data
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-pgtap@example.com', '{"role":"owner"}', '{}', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'customer-a-pgtap@example.com', '{}', '{}', 'authenticated', 'authenticated'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'customer-b-pgtap@example.com', '{}', '{}', 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- Seed owner personal fixture draft and profile via service_role
set local role service_role;
insert into public.profile_entries (user_id, content)
values ('aaaaaaaa-0000-4000-8000-000000000001', '{"name":"Owner Fixture"}')
on conflict (user_id) do update set content = excluded.content;

insert into public.documents (id, user_id, data)
values ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', '{"title":"Owner CV Fixture","kind":"cv"}')
on conflict (id) do update set data = excluded.data;

-- 1-3: Anon cannot read protected tables
set local role anon;
select throws_ok(
  $$select * from public.documents$$,
  '42501',
  null,
  'anon cannot select documents'
);
select throws_ok(
  $$select * from public.profile_entries$$,
  '42501',
  null,
  'anon cannot select profile_entries'
);
select throws_ok(
  $$select * from public.orders$$,
  '42501',
  null,
  'anon cannot select orders'
);

-- 4-9: Customer A creates own profile, document, and application; cannot see Owner data
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.documents where id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'Customer A cannot read Owner personal draft'
);
select is(
  (select count(*)::int from public.profile_entries where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0,
  'Customer A cannot read Owner profile bank'
);

select lives_ok(
  $$insert into public.profile_entries (content) values ('{"name":"Pelanggan A"}')$$,
  'Customer A can insert own profile_entries'
);
select lives_ok(
  $$insert into public.documents (id, data) values ('dddddddd-0000-4000-8000-000000000002', '{"title":"CV Pelanggan A","kind":"cv"}')$$,
  'Customer A can insert own document'
);
select lives_ok(
  $$insert into public.applications (id, data) values ('dddddddd-0000-4000-8000-000000000012', '{"company":"PT Fiktif","role":"Designer","status":"saved"}')$$,
  'Customer A can insert own application'
);
select throws_ok(
  $$insert into public.documents (user_id, data) values ('aaaaaaaa-0000-4000-8000-000000000003', '{"title":"Spoofed"}')$$,
  '42501',
  null,
  'Customer A cannot insert document owned by Customer B'
);

-- 10-17: Customer B isolation: cannot read, update, or delete Customer A or Owner rows
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.documents where user_id in ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002')),
  0,
  'Customer B sees zero documents from Owner or Customer A'
);
select is(
  (select count(*)::int from public.profile_entries where user_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  0,
  'Customer B sees zero profile_entries from Customer A'
);
select is(
  (select count(*)::int from public.applications where user_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  0,
  'Customer B sees zero applications from Customer A'
);

update public.documents set data = '{"title":"Tampered"}' where id = 'dddddddd-0000-4000-8000-000000000002';
delete from public.documents where id = 'dddddddd-0000-4000-8000-000000000002';
update public.applications set data = '{"company":"Tampered"}' where id = 'dddddddd-0000-4000-8000-000000000012';
delete from public.applications where id = 'dddddddd-0000-4000-8000-000000000012';

-- Privileged functions and direct order/export writes are blocked for authenticated role
select throws_ok(
  $$insert into public.orders (user_id, product, language, amount, payment) values ('aaaaaaaa-0000-4000-8000-000000000003', 'cv', 'id', 10000, 'manual')$$,
  '42501',
  null,
  'Authenticated user cannot directly insert orders'
);
select throws_ok(
  $$delete from public.exports$$,
  '42501',
  null,
  'Authenticated user cannot delete exports'
);
select throws_ok(
  $$select * from public.finalize_export('aaaaaaaa-0000-4000-8000-000000000003', 'eeeeeeee-0000-4000-8000-000000000001', 'p.pdf', '{"kind":"cv"}', false, false, 2, false)$$,
  '42501',
  null,
  'Authenticated user cannot call finalize_export directly'
);
select throws_ok(
  $$select public.confirm_payment('eeeeeeee-0000-4000-8000-000000000001', 'manual', null)$$,
  '42501',
  null,
  'Authenticated user cannot call confirm_payment directly'
);
select throws_ok(
  $$select * from public.audit_events$$,
  '42501',
  null,
  'Authenticated user cannot read audit_events'
);

-- 18-24: Verify Customer A rows remained untouched & Owner/Quota invariants under service_role
reset role;
set local role service_role;

select is(
  (select data->>'title' from public.documents where id = 'dddddddd-0000-4000-8000-000000000002'),
  'CV Pelanggan A',
  'Customer A document was not modified or deleted by Customer B'
);
select is(
  (select data->>'company' from public.applications where id = 'dddddddd-0000-4000-8000-000000000012'),
  'PT Fiktif',
  'Customer A application was not modified or deleted by Customer B'
);

-- Customer A uses 2 combined free exports (1 CV + 1 letter), 3rd fails with EXPORT_LIMIT
select lives_ok(
  $$select * from public.finalize_export('aaaaaaaa-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000011', 'a/1.pdf', '{"kind":"cv"}', false, false, 2, false)$$,
  'Customer A first export (CV) succeeds'
);
select lives_ok(
  $$select * from public.finalize_export('aaaaaaaa-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000012', 'a/2.pdf', '{"kind":"letter"}', false, false, 2, false)$$,
  'Customer A second export (Letter) succeeds'
);
select throws_ok(
  $$select * from public.finalize_export('aaaaaaaa-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000013', 'a/3.pdf', '{"kind":"cv"}', false, false, 2, false)$$,
  'P0001',
  'EXPORT_LIMIT',
  'Customer A third export is rejected with EXPORT_LIMIT'
);

-- Owner can export beyond customer quota without consuming customer credits
select lives_ok(
  $$select * from public.finalize_export('aaaaaaaa-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000021', 'owner/1.pdf', '{"kind":"cv"}', true, true, 2, false)$$,
  'Owner can export premium template without customer quota'
);
select is(
  (select is_free from public.exports where request_id = 'eeeeeeee-0000-4000-8000-000000000021'),
  false,
  'Owner export is not marked as customer free credit'
);

select * from finish();
rollback;
