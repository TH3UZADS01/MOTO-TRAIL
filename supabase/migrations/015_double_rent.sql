-- After 014. Keep the base amount and due dates in existing saves.
do $migration$
declare
 definition text:=pg_get_functiondef('moto_private.settled_finance(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
begin
 if strpos(definition,'bank:=bank+n*coalesce(')=0 then
  raise exception 'Unexpected weekly settlement function. Check migrations 013 and 014.';
 end if;
 execute replace(definition,'bank:=bank+n*coalesce(','bank:=bank+2*n*coalesce(');
end
$migration$;
