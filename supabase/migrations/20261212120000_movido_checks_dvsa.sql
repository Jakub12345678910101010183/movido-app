-- Movido Checks: DVSA style daily HGV walkaround check.
--
-- Additive and idempotent (safe to run twice). Nothing existing is removed and
-- no existing rows are modified.
--
--   * vehicle_checks gets the fields a DVSA defect report record needs:
--       checklist_version     'legacy_v0' (old 11 item app) or 'dvsa_hgv_v1'
--       declaration_accepted  driver ticked the declaration
--       declaration_text      the exact wording the driver accepted (server copy)
--       signature_url         the driver's signature as a data:image URL
--                             (same format and limit as jobs.pod_signature)
--       driver_name, vehicle_registration  snapshots, so the record still reads
--                             correctly after a driver or vehicle is renamed/removed
--       rectifications        {item_key: {by_name, by_user, note, at}} per defect
--       rectified_at, rectified_by, rectified_by_name, rectification_note
--                             set once every reported defect is rectified
--   * driver_submit_vehicle_check(): same name, every old argument unchanged, so
--     the native app in production (9 named args) keeps working. New optional
--     args p_checklist_version, p_declaration, p_signature. The old 9 argument
--     overload is dropped first so PostgREST never sees two candidates.
--     It accepts the 32 DVSA item keys and the 11 legacy keys, refuses
--     duplicate keys, and for 'dvsa_hgv_v1' requires the full list, the
--     declaration and a signature. Result and "critical" are still computed
--     here, never taken from the client.
--   * office_rectify_vehicle_check(): admin/dispatcher of the same company marks
--     one, several or all defects of a check as rectified (name, note, time).
--     Writes an audit_log row. vehicle_checks still has no UPDATE policy.
--   * Critical defect alert: an AFTER INSERT trigger on vehicle_checks writes a
--     messages row (sender 'system', recipient 'dispatch', channel 'alert') so
--     every office user sees it through the messages realtime feed. It never
--     blocks the check. TODO(email): send an email to the company's managers
--     here (or from an Edge Function on this message) once an email provider
--     key exists. No email is sent today.
--   * vehicle_checks is added to the supabase_realtime publication so the
--     Vehicle checks page updates live.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.vehicle_checks add column if not exists checklist_version text not null default 'legacy_v0';
alter table public.vehicle_checks add column if not exists declaration_accepted boolean not null default false;
alter table public.vehicle_checks add column if not exists declaration_text text;
alter table public.vehicle_checks add column if not exists signature_url text;
alter table public.vehicle_checks add column if not exists driver_name text;
alter table public.vehicle_checks add column if not exists vehicle_registration text;
alter table public.vehicle_checks add column if not exists rectifications jsonb not null default '{}'::jsonb;
alter table public.vehicle_checks add column if not exists rectified_at timestamptz;
alter table public.vehicle_checks add column if not exists rectified_by uuid;
alter table public.vehicle_checks add column if not exists rectified_by_name text;
alter table public.vehicle_checks add column if not exists rectification_note text;

alter table public.vehicle_checks drop constraint if exists vehicle_checks_checklist_version_check;
alter table public.vehicle_checks add constraint vehicle_checks_checklist_version_check
  check (checklist_version in ('legacy_v0', 'dvsa_hgv_v1'));
alter table public.vehicle_checks drop constraint if exists vehicle_checks_signature_format;
alter table public.vehicle_checks add constraint vehicle_checks_signature_format
  check (signature_url is null or (signature_url ~ '^data:image/(png|jpeg|svg\+xml);base64,' and length(signature_url) <= 400000));
alter table public.vehicle_checks drop constraint if exists vehicle_checks_rectifications_object;
alter table public.vehicle_checks add constraint vehicle_checks_rectifications_object
  check (jsonb_typeof(rectifications) = 'object');
alter table public.vehicle_checks drop constraint if exists vehicle_checks_rectification_note_len;
alter table public.vehicle_checks add constraint vehicle_checks_rectification_note_len
  check (rectification_note is null or char_length(rectification_note) <= 1000);

-- Open defects first on the office page and the dashboard alert.
create index if not exists vehicle_checks_open_critical_idx on public.vehicle_checks (organization_id, checked_at desc)
  where critical_defect and rectified_at is null;

-- ---------------------------------------------------------------------------
-- Checklist definition (server copy; clients keep the same keys)
-- ---------------------------------------------------------------------------

create or replace function public.vehicle_check_keys(p_version text)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case p_version
    when 'dvsa_hgv_v1' then array[
      -- Inside the cab
      'mirrors', 'windscreen', 'wipers_washers', 'front_view', 'warning_lamps', 'steering', 'horn',
      'brakes', 'height_marker', 'seatbelts', 'tachograph',
      -- Outside: lights, body, plates
      'lights', 'reflectors', 'markers', 'number_plates', 'body', 'spray_suppression', 'exhaust_smoke', 'battery',
      -- Wheels, tyres and brake lines
      'tyres', 'wheel_fixings', 'brake_lines',
      -- Coupling and load
      'coupling', 'electrical_connections', 'landing_legs', 'load_security', 'warning_plates',
      -- Fluids and leaks
      'fuel_leaks', 'adblue', 'fluid_levels',
      -- Anything else
      'damage', 'other']
    else array['tyres', 'lights', 'brakes', 'mirrors', 'body', 'trailer', 'coupling',
               'fluids', 'safety_equipment', 'damage', 'other']
  end;
$function$;

-- A failed item that makes the vehicle unroadworthy: "do not drive".
create or replace function public.vehicle_check_critical_keys(p_version text)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case p_version
    when 'dvsa_hgv_v1' then array[
      'mirrors', 'wipers_washers', 'steering', 'brakes', 'seatbelts', 'lights', 'tyres', 'wheel_fixings',
      'brake_lines', 'coupling', 'electrical_connections', 'load_security', 'fuel_leaks']
    else array['tyres', 'lights', 'brakes', 'coupling']
  end;
$function$;

create or replace function public.vehicle_check_declaration(p_version text)
returns text
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case p_version
    when 'dvsa_hgv_v1' then
      'I confirm that I have carried out the daily walkaround check of this vehicle in line with DVSA guidance, '
      || 'that the results and defects recorded above are a true record, and that I will not drive the vehicle '
      || 'with a defect that makes it unroadworthy until it has been rectified.'
    else null
  end;
$function$;

-- ---------------------------------------------------------------------------
-- Driver submit (backward compatible)
-- ---------------------------------------------------------------------------

drop function if exists public.driver_submit_vehicle_check(uuid, jsonb, integer, integer, text, text[], double precision, double precision, timestamptz);

create or replace function public.driver_submit_vehicle_check(
  p_request_id uuid,
  p_items jsonb,
  p_vehicle_id integer default null,
  p_odometer integer default null,
  p_notes text default null,
  p_photos text[] default '{}',
  p_lat double precision default null,
  p_lng double precision default null,
  p_checked_at timestamptz default null,
  p_checklist_version text default null,
  p_declaration boolean default null,
  p_signature text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  me         record;
  v_vehicle  integer;
  v_version  text := coalesce(nullif(trim(p_checklist_version), ''), 'legacy_v0');
  v_items    jsonb := '[]'::jsonb;
  it         jsonb;
  v_key      text;
  v_status   text;
  v_seen     text[] := '{}';
  v_fail     integer := 0;
  v_critical boolean := false;
  v_row      public.vehicle_checks;
  v_allowed  text[];
  v_crit     text[];
  v_reg      text;
  v_name     text;
begin
  select * into me from public.driver_require();
  if p_request_id is null then
    raise exception 'REQUEST_ID_REQUIRED' using errcode = 'MV400';
  end if;
  select * into v_row from public.vehicle_checks where client_request_id = p_request_id and driver_id = me.driver_id;
  if found then
    return jsonb_build_object('id', v_row.id, 'result', v_row.result, 'critical_defect', v_row.critical_defect, 'replayed', true);
  end if;

  if v_version not in ('legacy_v0', 'dvsa_hgv_v1') then
    raise exception 'INVALID_CHECKLIST' using errcode = 'MV400';
  end if;
  -- New DVSA items are accepted from any client; the legacy 11 stay valid so
  -- the native app in production keeps submitting.
  v_allowed := public.vehicle_check_keys('dvsa_hgv_v1') || public.vehicle_check_keys('legacy_v0');
  v_crit := case when v_version = 'dvsa_hgv_v1' then public.vehicle_check_critical_keys('dvsa_hgv_v1')
                 else public.vehicle_check_critical_keys('legacy_v0') end;

  v_vehicle := coalesce(p_vehicle_id, me.vehicle_id);
  if v_vehicle is null then
    raise exception 'NO_VEHICLE' using errcode = 'MV409';
  end if;
  select registration into v_reg from public.vehicles where id = v_vehicle and organization_id = me.organization_id;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'MV404';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ITEMS_REQUIRED' using errcode = 'MV400';
  end if;

  -- The result is computed here, never taken from the client.
  for it in select value from jsonb_array_elements(p_items) loop
    v_key := it->>'key';
    v_status := it->>'status';
    if v_key is null or not (v_key = any (v_allowed)) or v_status is null or v_status not in ('pass', 'fail', 'na') then
      raise exception 'INVALID_ITEM' using errcode = 'MV400';
    end if;
    if v_key = any (v_seen) then
      raise exception 'DUPLICATE_ITEM' using errcode = 'MV400';
    end if;
    v_seen := v_seen || v_key;
    if v_status = 'fail' then
      v_fail := v_fail + 1;
      if v_key = any (v_crit) then v_critical := true; end if;
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'key', v_key, 'status', v_status, 'critical', v_key = any (v_crit),
      'note', nullif(left(trim(coalesce(it->>'note', '')), 500), '')));
  end loop;

  if v_version = 'dvsa_hgv_v1' then
    if exists (select 1 from unnest(public.vehicle_check_keys('dvsa_hgv_v1')) k where not (k = any (v_seen))) then
      raise exception 'CHECKLIST_INCOMPLETE' using errcode = 'MV400';
    end if;
    if p_declaration is distinct from true then
      raise exception 'DECLARATION_REQUIRED' using errcode = 'MV400';
    end if;
    if nullif(p_signature, '') is null then
      raise exception 'SIGNATURE_REQUIRED' using errcode = 'MV400';
    end if;
  end if;
  if nullif(p_signature, '') is not null
     and (p_signature !~ '^data:image/(png|jpeg|svg\+xml);base64,' or length(p_signature) > 400000) then
    raise exception 'INVALID_SIGNATURE' using errcode = 'MV400';
  end if;
  if coalesce(array_length(p_photos, 1), 0) > 8 or not public.driver_paths_ok(p_photos, me.organization_id, me.driver_id) then
    raise exception 'INVALID_PHOTOS' using errcode = 'MV400';
  end if;
  if p_odometer is not null and (p_odometer < 0 or p_odometer > 5000000) then
    raise exception 'INVALID_ODOMETER' using errcode = 'MV400';
  end if;

  select name into v_name from public.drivers where id = me.driver_id;

  insert into public.vehicle_checks
    (organization_id, driver_id, vehicle_id, client_request_id, result, items, defects_count, critical_defect,
     odometer, notes, photos, location_lat, location_lng, checked_at,
     checklist_version, declaration_accepted, declaration_text, signature_url, driver_name, vehicle_registration)
  values (me.organization_id, me.driver_id, v_vehicle, p_request_id,
          case when v_fail > 0 then 'fail' else 'pass' end, v_items, v_fail, v_critical,
          p_odometer, nullif(left(trim(p_notes), 2000), ''), coalesce(p_photos, '{}'), p_lat, p_lng,
          public.driver_event_time(p_checked_at, interval '7 days'),
          v_version, coalesce(p_declaration, false),
          case when p_declaration then public.vehicle_check_declaration(v_version) end,
          nullif(p_signature, ''), v_name, v_reg)
  on conflict (client_request_id) do nothing
  returning * into v_row;
  if v_row.id is null then
    select * into v_row from public.vehicle_checks where client_request_id = p_request_id;
  end if;
  return jsonb_build_object('id', v_row.id, 'result', v_row.result, 'critical_defect', v_row.critical_defect, 'replayed', false);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Office: defect rectification
-- ---------------------------------------------------------------------------

create or replace function public.office_rectify_vehicle_check(
  p_check_id uuid,
  p_rectified_by_name text,
  p_note text default null,
  p_item_keys text[] default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_org    uuid := public.auth_org_id();
  v_row    public.vehicle_checks;
  v_failed text[];
  v_keys   text[];
  v_name   text := nullif(left(trim(coalesce(p_rectified_by_name, '')), 120), '');
  v_note   text := nullif(left(trim(coalesce(p_note, '')), 1000), '');
  v_rect   jsonb;
  v_all    boolean;
  k        text;
begin
  if auth.uid() is null or v_org is null or not (coalesce(public.auth_role(), '') = any (array['admin', 'dispatcher'])) then
    raise exception 'NOT_ALLOWED' using errcode = 'MV403';
  end if;
  if v_name is null then
    raise exception 'NAME_REQUIRED' using errcode = 'MV400';
  end if;
  select * into v_row from public.vehicle_checks where id = p_check_id and organization_id = v_org for update;
  if not found then
    raise exception 'CHECK_NOT_FOUND' using errcode = 'MV404';
  end if;
  select coalesce(array_agg(e->>'key'), '{}') into v_failed
    from jsonb_array_elements(v_row.items) e where e->>'status' = 'fail';
  if coalesce(array_length(v_failed, 1), 0) = 0 then
    raise exception 'NO_DEFECTS' using errcode = 'MV409';
  end if;

  -- Default: every defect not yet rectified.
  if p_item_keys is null or coalesce(array_length(p_item_keys, 1), 0) = 0 then
    select coalesce(array_agg(f), '{}') into v_keys from unnest(v_failed) f where not (v_row.rectifications ? f);
  else
    v_keys := p_item_keys;
  end if;
  foreach k in array v_keys loop
    if not (k = any (v_failed)) then
      raise exception 'INVALID_ITEM' using errcode = 'MV400';
    end if;
  end loop;

  v_rect := v_row.rectifications;
  foreach k in array v_keys loop
    v_rect := v_rect || jsonb_build_object(k, jsonb_build_object(
      'by_name', v_name, 'by_user', auth.uid(), 'note', v_note, 'at', now()));
  end loop;

  v_all := not exists (select 1 from unnest(v_failed) f where not (v_rect ? f));
  update public.vehicle_checks
     set rectifications     = v_rect,
         rectified_at       = case when v_all and rectified_at is null then now() else rectified_at end,
         rectified_by       = case when v_all and rectified_at is null then auth.uid() else rectified_by end,
         rectified_by_name  = case when v_all and rectified_at is null then v_name else rectified_by_name end,
         rectification_note = case when v_all and rectified_at is null then v_note else rectification_note end
   where id = v_row.id
  returning * into v_row;

  insert into public.audit_log (actor_id, action, resource_type, resource_id, changes)
  values (auth.uid(), 'vehicle_check.rectify', 'vehicle_check', v_row.id,
          jsonb_build_object('items', to_jsonb(v_keys), 'by_name', v_name, 'note', v_note,
                             'fully_rectified', v_row.rectified_at is not null));

  return jsonb_build_object('id', v_row.id, 'rectifications', v_row.rectifications,
                            'rectified_at', v_row.rectified_at, 'rectified_by_name', v_row.rectified_by_name);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Critical defect alert for the office
-- ---------------------------------------------------------------------------

create or replace function public.vehicle_checks_critical_alert()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_defects text;
begin
  if not new.critical_defect then
    return new;
  end if;
  select string_agg(replace(e->>'key', '_', ' ') || coalesce(': ' || (e->>'note'), ''), '; ')
    into v_defects
    from jsonb_array_elements(new.items) e
   where e->>'status' = 'fail' and (e->>'critical')::boolean;
  -- recipient 'dispatch' + sender 'system': office users see it (messages
  -- office RLS), drivers do not, no push is sent (messages_push_notify skips
  -- 'dispatch'), and the Messenger driver threads ignore it.
  insert into public.messages (sender_id, recipient_id, channel, content, organization_id)
  values ('system', 'dispatch', 'alert',
          left('VEHICLE CHECK: DO NOT DRIVE. Safety critical defect on '
               || coalesce(new.vehicle_registration, 'vehicle #' || new.vehicle_id::text, 'a vehicle')
               || ' reported by ' || coalesce(new.driver_name, 'driver #' || new.driver_id::text, 'a driver')
               || coalesce('. ' || v_defects, '') || ' [check:' || new.id::text || ']', 1000),
          new.organization_id);
  -- TODO(email): notify the company's admins by email once an email provider
  -- key is configured (e.g. an Edge Function listening for these messages).
  return new;
exception when others then
  -- Alerts are best effort: never block the check that triggered them.
  raise warning 'vehicle_checks_critical_alert: %', sqlerrm;
  return new;
end;
$function$;

drop trigger if exists vehicle_checks_critical_alert on public.vehicle_checks;
create trigger vehicle_checks_critical_alert after insert on public.vehicle_checks
  for each row execute function public.vehicle_checks_critical_alert();

-- Live updates on the office Vehicle checks page.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vehicle_checks') then
    execute 'alter publication supabase_realtime add table public.vehicle_checks';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.vehicle_checks_critical_alert() from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.vehicle_check_keys(text)',
    'public.vehicle_check_critical_keys(text)',
    'public.vehicle_check_declaration(text)',
    'public.driver_submit_vehicle_check(uuid, jsonb, integer, integer, text, text[], double precision, double precision, timestamptz, text, boolean, text)',
    'public.office_rectify_vehicle_check(uuid, text, text, text[])'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
