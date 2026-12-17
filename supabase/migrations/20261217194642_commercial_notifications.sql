begin;

create table public.notification_campaigns (
  id uuid primary key,
  sender_id uuid references public.profiles(id) on delete set null,
  audience text not null check (audience in ('all', 'management', 'team', 'person')),
  target text,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 300),
  recipient_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.notification_devices (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('web', 'expo')),
  address text not null,
  keys jsonb,
  updated_at timestamptz not null default now(),
  unique (channel, address)
);

create index notification_devices_user_id_idx on public.notification_devices(user_id);

alter table public.notifications
  add column campaign_id uuid references public.notification_campaigns(id) on delete set null;
create index notifications_campaign_id_idx on public.notifications(campaign_id);
alter table public.notification_campaigns enable row level security;
alter table public.notification_devices enable row level security;
revoke all on public.notification_campaigns, public.notification_devices from public, anon, authenticated;
grant select on public.notification_campaigns to service_role;
grant select, insert, update, delete on public.notification_devices to service_role;

alter policy notifications_read_own on public.notifications
  using (user_id = (select auth.uid()) and (select private.session_access_allowed()));
alter policy notifications_update_own on public.notifications
  using (user_id = (select auth.uid()) and (select private.session_access_allowed()))
  with check (user_id = (select auth.uid()) and (select private.session_access_allowed()));

-- Join accounts back to the current roster, using stable IDs even when team names change.
create view private.notification_audience with (security_invoker = true) as
select p.id, p.role, coalesce(nullif(w.display_name, ''), p.full_name) as name,
  case when w.role = 'sales_manager' then w.id else w.manager_id end as management_id,
  case when w.role = 'coordinator' then w.id else w.coordinator_id end as team_id
from public.profiles p
left join public.commercial_workers w on w.rut = lower(regexp_replace(p.rut, '[^0-9kK]', '', 'g'))
left join public.registration_controls c on c.rut = lower(regexp_replace(p.rut, '[^0-9kK]', '', 'g'))
where p.active and p.employment_status = 'active'
  and (p.role = 'admin' or (coalesce(c.enabled, true) and
    (private.roster_exception(lower(regexp_replace(p.rut, '[^0-9kK]', '', 'g')), p.role)
     or (p.role in ('seller', 'coordinator', 'sales_manager') and w.role = p.role and w.active and w.status = 'active'))));
revoke all on private.notification_audience from public, anon, authenticated, service_role;

create function public.notification_targets() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'management', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', coalesce(nullif(w.display_name, ''), w.name)) order by w.name)
      from public.commercial_workers w where w.role = 'sales_manager' and w.active and w.status = 'active'
        and exists (select 1 from private.notification_audience a where a.management_id = w.id)), '[]'::jsonb),
    'team', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', coalesce(nullif(w.team_name, ''), w.name), 'detail', w.name) order by coalesce(nullif(w.team_name, ''), w.name))
      from public.commercial_workers w where w.role = 'coordinator'
        and exists (select 1 from private.notification_audience a where a.team_id = w.id)), '[]'::jsonb),
    'person', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name)
      from private.notification_audience a), '[]'::jsonb))
  where (select private.session_access_allowed()) and (select private.is_admin());
$$;
revoke all on function public.notification_targets() from public, anon, authenticated;
grant execute on function public.notification_targets() to authenticated;

create function public.publish_commercial_notice(
  p_id uuid, p_sender uuid, p_audience text, p_target text, p_title text, p_body text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prior public.notification_campaigns;
  total integer;
begin
  if not exists (select 1 from private.notification_audience a where a.id = p_sender and a.role = 'admin') then
    raise exception 'Se requiere un perfil administrador.';
  end if;
  if p_audience is null or p_audience not in ('all', 'management', 'team', 'person')
     or (p_audience <> 'all' and coalesce(p_target, '') = '') then
    raise exception 'Selecciona los destinatarios.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  select * into prior from public.notification_campaigns where id = p_id;
  if found then
    if prior.sender_id is distinct from p_sender or prior.audience is distinct from p_audience
       or prior.target is distinct from p_target or prior.title is distinct from p_title
       or prior.body is distinct from p_body then
      raise exception 'La referencia del aviso ya se utilizó.';
    end if;
    return jsonb_build_object('created', false, 'recipients', prior.recipient_count);
  end if;
  insert into public.notification_campaigns(id, sender_id, audience, target, title, body)
    values (p_id, p_sender, p_audience, p_target, p_title, p_body);
  insert into public.notifications(user_id, campaign_id, title, body, kind)
    select a.id, p_id, p_title, p_body, 'commercial_notice'
    from private.notification_audience a
    where p_audience = 'all'
      or (p_audience = 'management' and a.management_id = p_target)
      or (p_audience = 'team' and a.team_id = p_target)
      or (p_audience = 'person' and a.id::text = p_target);
  get diagnostics total = row_count;
  if total = 0 then raise exception 'El destinatario seleccionado no tiene acceso vigente.'; end if;
  update public.notification_campaigns set recipient_count = total where id = p_id;
  return jsonb_build_object('created', true, 'recipients', total);
end;
$$;
revoke all on function public.publish_commercial_notice(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.publish_commercial_notice(uuid, uuid, text, text, text, text) to service_role;

create function public.commercial_notice_devices(p_campaign uuid) returns setof public.notification_devices
language sql stable security definer set search_path = '' as $$
  select d.* from public.notification_devices d
  join public.notifications n on n.user_id = d.user_id and n.campaign_id = p_campaign
  join private.notification_audience a on a.id = d.user_id
  order by d.id;
$$;
revoke all on function public.commercial_notice_devices(uuid) from public, anon, authenticated;
grant execute on function public.commercial_notice_devices(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
