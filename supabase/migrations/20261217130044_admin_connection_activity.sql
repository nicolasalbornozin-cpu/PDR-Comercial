create table private.app_activity (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null
);

alter table private.app_activity enable row level security;
revoke all on private.app_activity from public, anon, authenticated;

create function private.record_app_activity()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  recorded_at timestamptz := statement_timestamp();
begin
  if actor is null or not private.session_access_allowed() then
    raise insufficient_privilege using message = 'La sesión no tiene acceso a la aplicación';
  end if;

  insert into private.app_activity as activity (user_id, last_seen_at)
  values (actor, recorded_at)
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at
  where activity.last_seen_at <= excluded.last_seen_at - interval '20 seconds';
end;
$$;

create function private.admin_app_activity()
returns table (
  user_id uuid,
  full_name text,
  role text,
  last_connection_at timestamptz,
  online boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() or not private.session_access_allowed() then
    raise insufficient_privilege using message = 'Solo un administrador puede consultar las conexiones';
  end if;

  return query
  select profile.id,
         profile.full_name,
         profile.role,
         greatest(activity.last_seen_at, account.last_sign_in_at),
         profile.active and profile.employment_status = 'active'
           and coalesce(activity.last_seen_at >= statement_timestamp() - interval '2 minutes', false)
  from public.profiles profile
  join auth.users account on account.id = profile.id
  left join private.app_activity activity on activity.user_id = profile.id
  order by 5 desc, 4 desc nulls last, profile.full_name, profile.id;
end;
$$;

create function public.record_app_activity()
returns void
language sql security invoker set search_path = ''
as $$ select private.record_app_activity(); $$;

create function public.admin_app_activity()
returns table (user_id uuid, full_name text, role text, last_connection_at timestamptz, online boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_app_activity(); $$;

revoke execute on function private.record_app_activity(), public.record_app_activity(),
  private.admin_app_activity(), public.admin_app_activity() from public, anon;
grant execute on function private.record_app_activity(), public.record_app_activity(),
  private.admin_app_activity(), public.admin_app_activity() to authenticated;
