-- Extend the existing paid paint operation without permitting mechanical upgrades.
begin;
do $migration$
declare
 body text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 marker text:=$m$foreach k in array array['rimColor','boxColor','finish'] loop$m$;
 old_finishes text:=$m$('brilho','metalico','fosco')$m$;
begin
 if strpos(body,'workshop_kit')>0 then return; end if;
 if strpos(body,marker)=0 or strpos(body,old_finishes)=0 or strpos(body,'mirrors')=0 then
  raise exception 'Check workshop migrations through 026';
 end if;
 body:=replace(body,old_finishes,$m$('brilho','metalico','fosco','perolizado','cromado')$m$);
 execute replace(body,marker,$check$
  -- workshop_kit
  if style?'kit' then
   if jsonb_typeof(style->'kit')<>'object' then return null; end if;
   for k in select jsonb_object_keys(style->'kit') loop
    if jsonb_typeof(style->'kit'->k)<>'string' or not (
     case
      when k in ('wheel','tank','fairing','frame','seat','thread','spring','ink') then style->'kit'->>k ~ '^#[0-9a-fA-F]{6}$'
      when k in ('guards','gps','saddles','tankBag','can') then style->'kit'->>k='on'
      when k='barEnds' then style->'kit'->>k='pcx'
      when k='screen' then style->'kit'->>k in ('clear','smoke','high','sport')
      when k='graphics' then style->'kit'->>k in ('race','rally','number','bolt')
      when k='carbon' then style->'kit'->>k in ('tank','fairing','both')
      when k='lamp' then style->'kit'->>k in ('white','yellow','ice')
      when k='wheels' then style->'kit'->>k in ('spokes','alloy')
      when k='topCase' then style->'kit'->>k in ('plastic','aluminium')
      when k='baggage' then style->'kit'->>k in ('pack','roll')
      else false end
    ) then return null; end if;
   end loop;
  end if;
  a:=a #- array['garage',op->>'bike','kit'];
  b:=b #- array['garage',op->>'bike','kit'];
 $check$||marker);
end
$migration$;
commit;
