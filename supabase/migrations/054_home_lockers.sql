-- Extend the existing save and receipt checks without changing old saves.
begin;
do $migration$
declare
 v text:=pg_get_functiondef('public.moto_valid_life(jsonb)'::regprocedure);
 s text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 allowed text:=$q$'coffee','bag','camp']$q$;
 marker text:='units:=units+inc;';
begin
 if strpos(v,'locker_stock')>0 and strpos(s,'locker_delta')>0 then return;end if;
 if strpos(v,allowed)=0 or strpos(v,'return units<=20;')=0
    or strpos(s,marker)=0 or strpos(s,'if inc>0 then')=0 or strpos(s,'{settings,parts,backpack}')=0
    or strpos(s,'inc int;')=0 then raise exception 'Check inventory validators through 053';end if;
 v:=replace(v,allowed,$q$'coffee','bag','camp','lockers']$q$);
 execute replace(v,'return units<=20;',$q$
  if n?'lockers' then
   declare
    locker_id text; locker_stock jsonb; item_value jsonb;
    has_kit boolean:=bag?'kit';
   begin
    if jsonb_typeof(n->'lockers')<>'object' then return false;end if;
    for locker_id,locker_stock in select * from jsonb_each(n->'lockers') loop
     if locker_id!~'^[0-6]$' or jsonb_typeof(locker_stock)<>'object' or locker_stock='{}'
        then return false;end if;
     if locker_id<>'0' and not coalesce(c->'homes','[]') @> jsonb_build_array(locker_id::int)
        then return false;end if;
     for k,item_value in select * from jsonb_each(locker_stock) loop
      if k not in ('water','meal','coffee','kit','picanha','linguica','frango','alho','soda')
         or jsonb_typeof(item_value)<>'number' or item_value::text!~'^[1-9][0-9]?$'
         then return false;end if;
      if k='kit' then
       if has_kit or item_value<>'1'::jsonb then return false;end if;
       has_kit:=true;
      end if;
     end loop;
    end loop;
   end;
  end if;
  return units<=20;$q$);
 -- A transfer must move the exact same quantity between the bag and one owned home.
 -- Withdrawals still run the equipped capacity check before skipping the purchase fee.
 s:=replace(s,'inc int;', $q$inc int; locker_delta int; locker_id text; moved text;$q$);
 s:=replace(s,'if inc>0 then',$q$
  locker_delta:=0;
  if a#>'{needs,lockers}' is distinct from n->'lockers' then
   for locker_id in select generate_series(0,6)::text loop
    locker_delta:=coalesce((n#>>array['lockers',locker_id,k])::int,0)
               -coalesce((a#>>array['needs','lockers',locker_id,k])::int,0);
    if locker_delta<>0 then
     if moved is not null or kind is distinct from 'checkpoint' or inc<>-locker_delta
       or a#>array['finance','leases',locker_id] is not null
       or b#>array['finance','leases',locker_id] is not null
       or (k='kit' and a#>'{needs,camp}' is not null) then return null;end if;
     moved:=k;
    end if;
   end loop;
  end if;
  if inc>0 then$q$);
 execute replace(s,marker,'if moved=k then continue;end if; '||marker);
end
$migration$;
commit;
