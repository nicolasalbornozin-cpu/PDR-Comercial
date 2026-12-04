do $migration$
declare
  validator text := pg_get_functiondef('private.valid_worker_metrics(jsonb)'::regprocedure);
begin
  if strpos(validator, '  elsif item.key = ''zeroSales'' then') = 0 then
    raise exception 'No se reconoce el validador de métricas';
  end if;
  execute replace(validator, '  elsif item.key = ''zeroSales'' then',
    $validation$  elsif item.key in ('teamAverageHeadcount','teamSellersWithSales','teamValidSales') then
   if jsonb_typeof(item.val) is distinct from 'number' then return false; end if;
   if (item.val#>>'{}')::numeric not between 0 and 1000000 then return false; end if;
   if item.key = 'teamAverageHeadcount' then
    if (item.val#>>'{}')::numeric <= 0 then return false; end if;
   elsif mod((item.val#>>'{}')::numeric,1) <> 0 then return false;
   end if;
  elsif item.key = 'zeroSales' then$validation$);
end;
$migration$;
