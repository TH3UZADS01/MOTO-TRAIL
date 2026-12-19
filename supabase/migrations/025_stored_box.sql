-- Compare ownership per bike while keeping the actual installed state for freight.
begin;
do $migration$
declare
 body text:=pg_get_functiondef('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 marker text:=$marker$nextgear:=b#>array['garage',v];$marker$;
begin
 if strpos(body,marker)=0 then raise exception 'Check workshop migrations through 024'; end if;
 if strpos(body,'storedBox')=0 then
  execute replace(body,marker,marker||$check$
   if gear?'storedBox' then
    if not (gear @> '{"box":false,"storedBox":true}') then return null; end if;
    gear:=(gear-'storedBox')||'{"box":true}'::jsonb;
   end if;
   if nextgear?'storedBox' then
    if not (nextgear @> '{"box":false,"storedBox":true}') then return null; end if;
    nextgear:=(nextgear-'storedBox')||'{"box":true}'::jsonb;
   end if;
  $check$);
 end if;
end
$migration$;
commit;
