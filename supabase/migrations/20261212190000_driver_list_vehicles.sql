-- Movido Checks: drivers pick the vehicle they are checking.
-- Drivers can only SELECT their own vehicle under RLS, so the browser Truck
-- check lists the company's vehicles through this narrow function instead:
-- id, fleet number and registration only, for the caller's own company.
create or replace function public.driver_list_vehicles()
returns table (id integer, vehicle_id text, registration text)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  me record;
begin
  select * into me from public.driver_require();
  return query
    select v.id, v.vehicle_id::text, v.registration::text
      from public.vehicles v
     where v.organization_id = me.organization_id
     order by v.vehicle_id;
end;
$function$;

revoke all on function public.driver_list_vehicles() from public, anon;
grant execute on function public.driver_list_vehicles() to authenticated, service_role;
