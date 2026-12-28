-- The dealership includes the selected paint in the price of a new bike.
-- Keep existing bikes, paid workshop changes and used listings unchanged.
begin;
do $migration$
declare
  body text := pg_get_functiondef('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
  original text := $old$garage:=jsonb_set(garage,array[id],default_gear||'{"km":0}');$old$;
  replacement text := $new$if n?'color' then
   if jsonb_typeof(n->'color')<>'string' or (n->>'color')!~'^#[0-9a-fA-F]{6}$' then return null; end if;
   garage:=jsonb_set(garage,array[id],default_gear||jsonb_build_object('km',0,'color',n->'color'));
  else
   garage:=jsonb_set(garage,array[id],default_gear||'{"km":0}');
  end if;$new$;
begin
  if strpos(body,replacement)>0 then return; end if;
  if strpos(body,'visualCost')=0 or array_length(string_to_array(body,original),1)<>2 then
    raise exception 'Check purchase and workshop migrations through 043';
  end if;
  execute replace(body,original,replacement);
end
$migration$;
commit;
