-- Commission is fixed per candidate. XP still shortens delivery times.
begin;
do $migration$
declare
 definition text:=pg_get_functiondef('moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 previous text:='fee:=round(gross*(30+lv*5)/100.0);';
begin
 if strpos(definition,previous)=0 or strpos(definition,'oldbook jsonb')=0
    or strpos(definition,'fee:=round(gross*(35+i*5)/100.0)')>0 then
  raise exception 'Unexpected carrier settlement function';
 end if;
 execute replace(definition,previous,$patch$
  fee:=round(gross*(35+i*5)/100.0);
  -- Offline receipts from older clients may already include the higher fee.
  -- Accept only the exact previous calculation. The full ledger and wallet
  -- must still balance, including any gratuity added below.
  if lv>i+1 and (y#>>array['book','fees',i::text])::bigint
      -(oldbook#>>array['fees',i::text])::bigint=round(gross*(30+lv*5)/100.0) then
   fee:=round(gross*(30+lv*5)/100.0);
  end if;
 $patch$);
end
$migration$;
commit;
