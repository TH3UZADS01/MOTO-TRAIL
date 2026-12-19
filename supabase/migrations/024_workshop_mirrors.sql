-- Let the existing workshop transaction settle one pair along with the paint.
begin;
do $migration$
declare
 body text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 marker text:=$marker$foreach k in array array['rimColor','boxColor','finish'] loop$marker$;
begin
 if strpos(body,marker)=0 then raise exception 'Check workshop migrations through 023'; end if;
 if strpos(body,'mirrors')=0 then
  execute replace(body,marker,$check$
   if style?'mirrors' and (style->'mirrors'<>'"r1200gs"'::jsonb or op->>'bike'='r1200gs') then
    return null;
   end if;
   a:=a #- array['garage',op->>'bike','mirrors'];
   b:=b #- array['garage',op->>'bike','mirrors'];
  $check$||marker);
 end if;
end
$migration$;
commit;
