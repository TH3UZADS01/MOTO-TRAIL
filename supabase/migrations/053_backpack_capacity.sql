-- A smaller pack can keep existing items. Enforce its limit when adding an item.
begin;
do $migration$
declare
 v text:=pg_get_functiondef('public.moto_valid_life(jsonb)'::regprocedure);
 s text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 marker text:='if inc>0 then';
begin
 if strpos(v,'return units<=20;')>0 and strpos(s,'{settings,parts,backpack}')>0 then return;end if;
 if strpos(v,'return units<=8;')=0 or strpos(v,'^[0-8]$')=0 or strpos(s,marker)=0
    or strpos(s,'picanha')=0 or strpos(s,'moto_valid_life(proposed)')=0 then
  raise exception 'Unexpected Moto Trail inventory validators';
 end if;
 execute replace(replace(v,'^[0-8]$','^([0-9]|1[0-9]|20)$'),'return units<=8;','return units<=20;');
 execute replace(s,marker,$sql$if inc>0 then
   if (select sum(value::int) from jsonb_each_text(n->'bag')) >
      (case coalesce(proposed#>>'{settings,parts,backpack}',
         case when proposed#>>'{settings,parts,top}' in ('viajeiro','motoboy')
              then proposed#>>'{settings,parts,top}' end)
       when 'small' then 10 when 'medium' then 12 when 'viajeiro' then 14
       when 'large' then 16 when 'motoboy' then 20 else 8 end)
   then return null;end if;$sql$);
end
$migration$;
commit;
