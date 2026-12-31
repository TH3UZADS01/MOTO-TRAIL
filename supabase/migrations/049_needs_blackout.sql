-- After 048. Preserve the sleep receipt and its existing fee and balance checks.
begin;
do $migration$
declare
 body text:=replace(pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure),chr(13),'');
 original text:=$old$coalesce((a#>>'{needs,energy}')::numeric,100)>1
   or not (n @> '{"food":10,"water":10,"energy":100}')$old$;
begin
 if strpos(body,'-- Hunger or thirst recovery')>0 then return;end if;
 if strpos(body,replace(original,chr(13),''))=0 or strpos(body,'picanha')=0 then
  raise exception 'Check Moto Trail migrations through 048';
 end if;
 execute replace(body,replace(original,chr(13),''),$new$not (
    (coalesce((a#>>'{needs,energy}')::numeric,100)<=1 and n @> '{"food":10,"water":10,"energy":100}')
    -- Hunger or thirst recovery. The last checkpoint may be up to 20 seconds old.
    or (a#>>'{needs,enabled}' is not distinct from 'true'
     and least(coalesce((a#>>'{needs,food}')::numeric,100),coalesce((a#>>'{needs,water}')::numeric,100))<=1
     and least((n->>'food')::numeric,(n->>'water')::numeric)=35
     and (n->>'energy')::numeric>=25)
   )$new$);
end
$migration$;
commit;
