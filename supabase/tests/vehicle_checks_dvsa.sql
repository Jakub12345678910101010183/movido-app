-- Regression: Movido Checks (DVSA walkaround). The old 9 argument native app
-- call still works, the DVSA checklist needs every item, the declaration and
-- a signature, a critical defect writes an office alert, the office can
-- rectify defects, drivers cannot, and other companies stay isolated. Rolled back.
-- Needs a database built from supabase/migrations, never production.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/vehicle_checks_dvsa.sql
begin;

insert into public.organizations (id, name, plan, plan_status, trial_ends_at) values
  ('00000000-0000-4000-a000-0000000000c1', 'Check A', 'starter', 'trial', now() + interval '14 days'),
  ('00000000-0000-4000-a000-0000000000c2', 'Check B', 'starter', 'trial', now() + interval '14 days');
insert into auth.users (id, email) values
  ('00000000-0000-4000-b000-0000000000c1', 'driver-a@check.test'),
  ('00000000-0000-4000-b000-0000000000c2', 'admin-a@check.test'),
  ('00000000-0000-4000-b000-0000000000c3', 'admin-b@check.test');
insert into public.users (id, email, name, role, organization_id) values
  ('00000000-0000-4000-b000-0000000000c1', 'driver-a@check.test', 'Driver A', 'driver', '00000000-0000-4000-a000-0000000000c1'),
  ('00000000-0000-4000-b000-0000000000c2', 'admin-a@check.test',  'Admin A',  'admin',  '00000000-0000-4000-a000-0000000000c1'),
  ('00000000-0000-4000-b000-0000000000c3', 'admin-b@check.test',  'Admin B',  'admin',  '00000000-0000-4000-a000-0000000000c2')
on conflict (id) do update set role = excluded.role, organization_id = excluded.organization_id;
insert into public.vehicles (id, vehicle_id, registration, organization_id) values
  (770001, 'T1', 'AB12 CDE', '00000000-0000-4000-a000-0000000000c1');
insert into public.drivers (id, name, user_id, organization_id, vehicle_id) values
  (770001, 'Driver A', '00000000-0000-4000-b000-0000000000c1', '00000000-0000-4000-a000-0000000000c1', 770001);

create temp table chk_result (name text, pass boolean, detail text) on commit drop;
grant insert, select on chk_result to authenticated;
create temp table chk_ids (name text, id uuid) on commit drop;
grant insert, select on chk_ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-b000-0000000000c1', true);

-- 1. Old native app payload (9 named args, legacy keys) still accepted.
insert into chk_ids select 'legacy', (public.driver_submit_vehicle_check(
  p_request_id => '00000000-0000-4000-c000-000000000001', p_items => '[{"key":"tyres","status":"pass"},{"key":"lights","status":"fail","note":"Offside indicator out"},{"key":"other","status":"na"}]'::jsonb,
  p_vehicle_id => null, p_odometer => 120000, p_notes => null, p_photos => '{}', p_lat => null, p_lng => null, p_checked_at => now())->>'id')::uuid;

-- 2. DVSA v1: incomplete list refused.
do $$ begin perform public.driver_submit_vehicle_check(
  p_request_id => '00000000-0000-4000-c000-000000000002', p_items => '[{"key":"tyres","status":"pass"}]'::jsonb,
  p_checklist_version => 'dvsa_hgv_v1', p_declaration => true, p_signature => 'data:image/png;base64,AA==');
  insert into chk_result values ('v1 incomplete refused', false, 'accepted');
exception when others then insert into chk_result values ('v1 incomplete refused', sqlerrm = 'CHECKLIST_INCOMPLETE', sqlerrm); end $$;

-- 3. DVSA v1: signature and declaration required.
do $$ declare items jsonb;
begin
  select jsonb_agg(jsonb_build_object('key', k, 'status', 'pass')) into items from unnest(public.vehicle_check_keys('dvsa_hgv_v1')) k;
  begin perform public.driver_submit_vehicle_check(p_request_id => '00000000-0000-4000-c000-000000000003', p_items => items,
      p_checklist_version => 'dvsa_hgv_v1', p_declaration => true);
    insert into chk_result values ('v1 signature required', false, 'accepted');
  exception when others then insert into chk_result values ('v1 signature required', sqlerrm = 'SIGNATURE_REQUIRED', sqlerrm); end;
  begin perform public.driver_submit_vehicle_check(p_request_id => '00000000-0000-4000-c000-000000000003', p_items => items,
      p_checklist_version => 'dvsa_hgv_v1', p_declaration => false, p_signature => 'data:image/png;base64,AA==');
    insert into chk_result values ('v1 declaration required', false, 'accepted');
  exception when others then insert into chk_result values ('v1 declaration required', sqlerrm = 'DECLARATION_REQUIRED', sqlerrm); end;
  begin perform public.driver_submit_vehicle_check(p_request_id => '00000000-0000-4000-c000-000000000003', p_items => items || '[{"key":"tyres","status":"fail","note":"x"}]'::jsonb,
      p_checklist_version => 'dvsa_hgv_v1', p_declaration => true, p_signature => 'data:image/png;base64,AA==');
    insert into chk_result values ('duplicate key refused', false, 'accepted');
  exception when others then insert into chk_result values ('duplicate key refused', sqlerrm = 'DUPLICATE_ITEM', sqlerrm); end;
  begin perform public.driver_submit_vehicle_check(p_request_id => '00000000-0000-4000-c000-000000000003', p_items => items,
      p_checklist_version => 'dvsa_hgv_v1', p_declaration => true, p_signature => 'javascript:alert(1)');
    insert into chk_result values ('bad signature refused', false, 'accepted');
  exception when others then insert into chk_result values ('bad signature refused', sqlerrm = 'INVALID_SIGNATURE', sqlerrm); end;
end $$;

-- 4. DVSA v1 full check with a critical defect (wheel fixings) and a minor one (horn).
insert into chk_ids select 'v1', (public.driver_submit_vehicle_check(
  p_request_id => '00000000-0000-4000-c000-000000000004',
  p_items => (select jsonb_agg(jsonb_build_object('key', k, 'status', case when k in ('wheel_fixings', 'horn') then 'fail' else 'pass' end,
                                                  'note', case when k = 'wheel_fixings' then 'Loose nut nearside front' when k = 'horn' then 'Weak' end))
                from unnest(public.vehicle_check_keys('dvsa_hgv_v1')) k),
  p_odometer => 120050, p_checklist_version => 'dvsa_hgv_v1', p_declaration => true,
  p_signature => 'data:image/png;base64,AA==')->>'id')::uuid;
insert into chk_result select 'replay returns same check',
  (public.driver_submit_vehicle_check(p_request_id => '00000000-0000-4000-c000-000000000004', p_items => '[{"key":"tyres","status":"pass"}]'::jsonb)->>'replayed') = 'true', '';

-- Drivers cannot rectify or update directly.
do $$ begin perform public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), 'Driver A', 'fixed it myself');
  insert into chk_result values ('driver cannot rectify', false, 'accepted');
exception when others then insert into chk_result values ('driver cannot rectify', sqlerrm = 'NOT_ALLOWED', sqlerrm); end $$;
do $$ declare n integer; begin update public.vehicle_checks set rectified_at = now(); get diagnostics n = row_count;
  insert into chk_result values ('driver cannot update checks', n = 0, n || ' rows');
exception when insufficient_privilege then insert into chk_result values ('driver cannot update checks', true, sqlerrm); end $$;
reset role;

insert into chk_result select 'legacy row stored as legacy_v0', checklist_version = 'legacy_v0' and result = 'fail' and critical_defect
  and not declaration_accepted and signature_url is null and vehicle_registration = 'AB12 CDE' and driver_name = 'Driver A',
  format('%s %s %s', checklist_version, result, critical_defect) from public.vehicle_checks where id = (select id from chk_ids where name = 'legacy');
insert into chk_result select 'v1 row stores declaration, signature, result', checklist_version = 'dvsa_hgv_v1' and result = 'fail'
  and critical_defect and defects_count = 2 and declaration_accepted and declaration_text like 'I confirm%'
  and signature_url like 'data:image/png%' and jsonb_array_length(items) = 32,
  format('%s defects=%s critical=%s items=%s', checklist_version, defects_count, critical_defect, jsonb_array_length(items))
  from public.vehicle_checks where id = (select id from chk_ids where name = 'v1');
insert into chk_result select 'horn is not critical in v1', not ((select e from public.vehicle_checks c, jsonb_array_elements(c.items) e
  where c.id = (select id from chk_ids where name = 'v1') and e->>'key' = 'horn')->>'critical')::boolean, '';
insert into chk_result select 'critical defects wrote office alerts', count(*) = 2, count(*)::text
  from public.messages where organization_id = '00000000-0000-4000-a000-0000000000c1' and sender_id = 'system'
   and recipient_id = 'dispatch' and channel = 'alert' and content like 'VEHICLE CHECK: DO NOT DRIVE%AB12 CDE%';

-- Office: other company cannot see or rectify.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-b000-0000000000c3', true);
insert into chk_result select 'other company sees no checks', count(*) = 0, count(*)::text from public.vehicle_checks;
insert into chk_result select 'other company sees no alert', count(*) = 0, count(*)::text from public.messages where sender_id = 'system';
do $$ begin perform public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), 'Admin B', null);
  insert into chk_result values ('other company cannot rectify', false, 'accepted');
exception when others then insert into chk_result values ('other company cannot rectify', sqlerrm = 'CHECK_NOT_FOUND', sqlerrm); end $$;

-- Office of the same company: partial then full rectification.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-b000-0000000000c2', true);
insert into chk_result select 'office sees alert', count(*) = 2, count(*)::text from public.messages where sender_id = 'system';
do $$ begin perform public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), 'Admin A', null, array['tyres']);
  insert into chk_result values ('rectify non defect refused', false, 'accepted');
exception when others then insert into chk_result values ('rectify non defect refused', sqlerrm = 'INVALID_ITEM', sqlerrm); end $$;
do $$ begin perform public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), '  ', null);
  insert into chk_result values ('rectifier name required', false, 'accepted');
exception when others then insert into chk_result values ('rectifier name required', sqlerrm = 'NAME_REQUIRED', sqlerrm); end $$;
insert into chk_result select 'partial rectification keeps check open',
  (r->'rectified_at') = 'null'::jsonb and (r->'rectifications') ? 'wheel_fixings', r::text
  from (select public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), 'Admin A', 'Nut torqued to spec', array['wheel_fixings']) r) x;
insert into chk_result select 'rest rectified closes the check',
  (r->>'rectified_at') is not null and r->>'rectified_by_name' = 'Fitter Bob', r::text
  from (select public.office_rectify_vehicle_check((select id from chk_ids where name = 'v1'), 'Fitter Bob', 'Horn replaced') r) x;
reset role;
insert into chk_result select 'rectification stored', rectified_by = '00000000-0000-4000-b000-0000000000c2' and rectification_note = 'Horn replaced'
  and rectifications->'wheel_fixings'->>'note' = 'Nut torqued to spec' and rectifications->'horn'->>'by_name' = 'Fitter Bob',
  rectifications::text from public.vehicle_checks where id = (select id from chk_ids where name = 'v1');
insert into chk_result select 'rectification audited', count(*) = 2, count(*)::text from public.audit_log
  where action = 'vehicle_check.rectify' and resource_id = (select id from chk_ids where name = 'v1');
insert into chk_result select 'old 9 argument overload removed', count(*) = 1, count(*)::text
  from pg_proc where proname = 'driver_submit_vehicle_check' and pronamespace = 'public'::regnamespace;

select case when pass then 'PASS' else 'FAIL' end as result, name, detail from chk_result;
do $$ begin
  if exists (select 1 from chk_result where not pass) then raise exception 'vehicle_checks_dvsa: FAILED'; end if;
end $$;
rollback;
