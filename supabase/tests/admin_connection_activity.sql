begin;
set constraints auth.on_auth_user_created immediate;

insert into public.commercial_workers (id, rut, name, role, active, status)
values ('__qa_activity_seller', '990009981', 'QA Activity Seller', 'seller', true, 'active');

insert into auth.users (id, email, last_sign_in_at, raw_user_meta_data, raw_app_meta_data)
values
  ('00000000-0000-4000-8000-000000000981', '990009981@pdr.internal', now() - interval '1 day',
    '{"rut":"990009981","name":"QA Activity Seller"}', '{"role":"admin"}'),
  ('00000000-0000-4000-8000-000000000982', '990009982@pdr.internal', now() - interval '1 day',
    '{"rut":"990009982","name":"QA Activity Admin"}', '{"role":"admin"}');

update public.profiles set role = 'seller' where id = '00000000-0000-4000-8000-000000000981';

do $permissions$
begin
  if has_function_privilege('anon', 'public.record_app_activity()', 'EXECUTE')
    or has_function_privilege('anon', 'public.admin_app_activity()', 'EXECUTE')
    or has_table_privilege('authenticated', 'private.app_activity', 'SELECT')
    or has_table_privilege('authenticated', 'private.app_activity', 'INSERT')
    or has_table_privilege('authenticated', 'private.app_activity', 'UPDATE')
  then raise exception 'Permisos de actividad demasiado amplios'; end if;
end $permissions$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000982","role":"authenticated"}',true) is not null;
do $history$
begin
  if not exists (select from public.admin_app_activity()
    where user_id = '00000000-0000-4000-8000-000000000981'
      and not online and last_connection_at = now() - interval '1 day')
  then raise exception 'El inicio de sesión previo debe aparecer en el historial'; end if;
end $history$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000981","role":"authenticated"}',true) is not null;
do $seller$
begin
  perform public.record_app_activity();
  begin
    perform public.admin_app_activity();
    raise exception 'Un ejecutivo pudo consultar las conexiones';
  exception when insufficient_privilege then
    null;
  end;
end $seller$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000982","role":"authenticated"}',true) is not null;
do $online$
begin
  if not exists (select from public.admin_app_activity()
    where user_id = '00000000-0000-4000-8000-000000000981'
      and online and last_connection_at > now() - interval '2 minutes')
  then raise exception 'No se registró la conexión del ejecutivo'; end if;
end $online$;

reset role;
update private.app_activity set last_seen_at = now() - interval '3 minutes'
where user_id = '00000000-0000-4000-8000-000000000981';
set local role authenticated;

do $offline$
begin
  if not exists (select from public.admin_app_activity()
    where user_id = '00000000-0000-4000-8000-000000000981'
      and not online and last_connection_at = now() - interval '3 minutes')
  then raise exception 'Se perdió la última conexión al vencer la actividad'; end if;
end $offline$;

reset role;
select 'PASS: actividad vigente e histórica, permisos y vencimiento' as result;
rollback;
