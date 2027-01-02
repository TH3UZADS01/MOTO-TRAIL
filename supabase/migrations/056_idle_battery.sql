-- Older clients sometimes charged at the moving rate while the odometer
-- stood still. Pay for that charge at the idle rate from unused server time.
begin;
do $migration$
declare
 original text := pg_get_functiondef('moto_private.settle_before_assistance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 anchor text := 'if service is not null or kind=''maintenance_buy'' or moto_private.ride_valid(';
 patch text := $patch$
   if kind='checkpoint' and km=0 and (a->'tanks'->>v)::numeric > (b->'tanks'->>v)::numeric then
    declare
     excess numeric := ((x->>'batteryCharge')::numeric-(m->>'batteryCharge')::numeric)*120-seconds;
    begin
     if excess>0 then
      -- Only this battery can use the extra credit. Do not extend the
      -- distance, wear or other bikes' time allowances. x is a validation
      -- copy only; the submitted document is stored unchanged.
      if excess>least(30,4*dt,budget-seconds) then return null; end if;
      budget:=budget-excess;
      x:=jsonb_set(x,'{batteryCharge}',to_jsonb((m->>'batteryCharge')::numeric+seconds/120));
     end if;
    end;
   end if;
   $patch$;
begin
 if strpos(original,anchor)=0 or strpos(original,'budget:=budget-excess')>0 then
  raise exception 'Unexpected maintenance validator';
 end if;
 execute replace(original,anchor,patch||anchor);
end
$migration$;
commit;
