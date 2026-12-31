-- After 047. Extend the existing snapshot and receipt checks without rewriting saves or RLS.
begin;
do $migration$
declare
 v text:=pg_get_functiondef('public.moto_valid_life(jsonb)'::regprocedure);
 s text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 old_items text:=$t$array['water','meal','coffee']$t$;
 all_items text:=$t$array['water','meal','coffee','kit','picanha','linguica','frango','alho','soda']$t$;
 fee_check text:=$t$n->>'enabled' is distinct from 'true' or round(spent) not in (4,6,16)$t$;
 prices text:=$t$case k when 'water' then 4 when 'meal' then 16 else 6 end$t$;
begin
 if strpos(v,all_items)>0 and strpos(s,all_items)>0 then return;end if;
 if strpos(v,old_items)=0 or strpos(v,'return units<=8;')=0 or strpos(s,old_items)=0
    or strpos(s,fee_check)=0 or strpos(s,prices)=0 or strpos(s,'visual_cost')=0 then
  raise exception 'Unexpected Moto Trail validators. Check migrations through 047';
 end if;
 v:=replace(v,$t$'coffee','bag']$t$,$t$'coffee','bag','camp']$t$);
 v:=replace(v,old_items,all_items);
 v:=replace(v,'if jsonb_typeof(bag->k)', $t$
  if k not in ('water','coffee','meal') and not bag?k then continue;end if;
  if k='kit' and bag->k<>'1'::jsonb then return false;end if;
  if jsonb_typeof(bag->k)$t$);
 execute replace(v,'return units<=8;', $t$
  if n?'camp' then
   if (bag->>'kit') is distinct from '1' or (n#>>'{camp,owner}') is distinct from 'solo'
    or jsonb_typeof(n#>'{camp,id}') is distinct from 'string'
    or (n->'camp')-array['owner','id','x','y','z','seats','pieces']<>'{}'::jsonb
    or n#>'{camp,seats}' is distinct from '[null,null,null,null]'::jsonb
    or jsonb_typeof(n#>'{camp,pieces}') is distinct from 'array'
    or jsonb_array_length(n#>'{camp,pieces}')>4 then return false;end if;
   foreach k in array array['x','y','z'] loop
    if jsonb_typeof(n#>array['camp',k]) is distinct from 'number' or abs((n#>>array['camp',k])::numeric)>=80000 then return false;end if;
   end loop;
   if exists(select from jsonb_array_elements(n#>'{camp,pieces}') p
    where jsonb_typeof(p) is distinct from 'object' or p-array['id','item','start','flip','served']<>'{}'::jsonb
     or jsonb_typeof(p->'id') is distinct from 'string' or jsonb_typeof(p->'start') is distinct from 'number'
     or coalesce(p->>'item','') not in ('picanha','linguica','frango','alho')
     or (p?'flip' and jsonb_typeof(p->'flip') is distinct from 'number')
     or (p?'served' and coalesce(p->>'served','') not in ('no ponto','queimada'))) then return false;end if;
  end if;
  return units<=8;$t$);
 s:=replace(s,old_items,all_items);
 s:=replace(s,fee_check,$t$(n->>'enabled' is distinct from 'true' and spent<>450) or round(spent) not in (4,6,16,450,60,25,30,12,8)$t$);
 s:=replace(s,prices,$t$case k when 'water' then 4 when 'meal' then 16 when 'coffee' then 6
   when 'kit' then 450 when 'picanha' then 60 when 'linguica' then 25 when 'frango' then 30 when 'alho' then 12 when 'soda' then 8 end$t$);
 execute replace(s,$t$if kind in ('home','supply','blackout') then$t$,$t$
 if kind='supply' and fee not in (4,6,16) and units<>1 then return null;end if;
 if kind in ('home','supply','blackout') then$t$);
end
$migration$;
create or replace function public.moto_camp_version() returns integer
language sql immutable set search_path='' as $$select 1$$;
revoke all on function public.moto_camp_version() from public,anon;
grant execute on function public.moto_camp_version() to authenticated;
commit;
