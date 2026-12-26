-- Keep the existing workshop price, ownership and balance checks.
begin;
do $migration$
declare
 definition text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 previous text:=$old$style->'mirrors'<>'"r1200gs"'::jsonb or op->>'bike'='r1200gs'$old$;
 allowed text:=$new$jsonb_typeof(style->'mirrors')<>'string' or style->>'mirrors'=op->>'bike'
    or style->>'mirrors' not in ('none','pop','cub','urban','caloi','biz','twister','xj6','harley',
      'gsx750','r15','africaTwin','r1200gs','xt660r','tiger800')$new$;
begin
 if strpos(definition,previous)>0 then
  execute replace(definition,previous,allowed);
 elsif strpos(definition,allowed)=0 then
  raise exception 'Check the workshop mirror validator installed by migration 024';
 end if;
end
$migration$;
commit;
