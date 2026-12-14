-- Keep the distance already ridden for each parcel still on board.
begin;
alter table moto_private.delivery_progress add column cargo jsonb not null default '{}';

do $migration$
declare
 body text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 marker text:='available:=coalesce(available,0)+traveled;';
begin
 if strpos(body,marker)=0 or strpos(body,'return result;')=0 then
  raise exception 'Unexpected freight settlement. Check migrations through 015.';
 end if;
 body:=replace(body,'traveled numeric:=', $vars$
  prior jsonb; pending jsonb:='{}'; parcel jsonb; parcel_id text; descriptor jsonb;
  total_kg int; capacity_kg int; segment numeric;
  traveled numeric:=$vars$);
 body:=replace(body,marker,$check$
  segment:=coalesce(available,0)+traveled;
  available:=segment;
  select cargo into prior from moto_private.delivery_progress where owner_id=uid;
  if delivery is not null and delivery->>'profession' is null then
   descriptor:=jsonb_build_array(bike,delivery->'load',delivery->'referenceKm');
   if prior#>array[delivery->>'id','route']=descriptor then
    available:=available+(prior#>>array[delivery->>'id','km'])::numeric;
   end if;
  end if;
  if delivery?'remaining' then
   if delivery?'profession' or jsonb_typeof(delivery->'remaining')<>'array'
    or jsonb_array_length(delivery->'remaining')>11 then return null;end if;
   capacity_kg:=(case when a#>array['garage',bike,'box']='true'::jsonb then 12 else 2 end)
                +(case when bike='africaTwin' then 12 else 0 end);
   total_kg:=case delivery->>'load' when '1' then 2 when '2' then 4 when '8' then 8 else 99 end;
   for parcel in select value from jsonb_array_elements(delivery->'remaining') loop
    parcel_id:=parcel->>'id';
    total_kg:=total_kg+case parcel->>'load' when '1' then 2 when '2' then 4 when '8' then 8 else 99 end;
    if total_kg>capacity_kg or parcel_id is null or parcel_id::uuid::text<>parcel_id
     or parcel_id=delivery->>'id' or pending?parcel_id
     or jsonb_typeof(parcel->'referenceKm') is distinct from 'number'
     or (parcel->>'referenceKm')::numeric not between 0.001 and 500 then return null;end if;
    descriptor:=jsonb_build_array(bike,parcel->'load',parcel->'referenceKm');
    -- New parcels never inherit the delivered parcel's earlier mileage.
    pending:=pending||jsonb_build_object(parcel_id,jsonb_build_object('route',descriptor,
     'km',segment+case when prior#>array[parcel_id,'route']=descriptor
       then (prior#>>array[parcel_id,'km'])::numeric else 0 end));
   end loop;
  end if;
 $check$);
 execute replace(body,'return result;', $save$
  if kind='freight' then
   update moto_private.delivery_progress set cargo=pending where owner_id=uid;
  end if;
  return result;
 $save$);
end
$migration$;
commit;
