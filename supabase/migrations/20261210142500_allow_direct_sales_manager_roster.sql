-- A sales manager may supervise some sellers directly. Their roster entry
-- remains a manager, including when it is also used as a seller's supervisor.
do $migration$
declare
  definition text := pg_get_functiondef('private.publish_dotacion(jsonb,jsonb)'::regprocedure);
  prior text := $prior$c->>'rut'=x->>'coordinator_rut' and c->>'role'='coordinator'$prior$;
  direct_reports text := $direct$c->>'rut'=x->>'coordinator_rut' and (
    c->>'role'='coordinator' or (
      c->>'role'='sales_manager' and c->>'rut'=x->>'manager_rut'
    )
  )$direct$;
begin
  if strpos(definition, direct_reports) > 0 then
    return;
  end if;
  if strpos(definition, prior) = 0 then
    raise exception 'No se encontró la validación de supervisores de Dotación';
  end if;
  execute replace(definition, prior, direct_reports);
end $migration$;
