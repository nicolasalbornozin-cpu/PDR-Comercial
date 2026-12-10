create or replace function private.commercial_profile_assignment(p_preview_worker_id text)
returns table (team_name text, coordinator_name text, coordinator_display_name text)
language sql stable security definer set search_path = '' as $$
  select case when w.role = 'seller' then c.team_name else w.team_name end,
         c.name, c.display_name
  from public.profiles p
  join public.commercial_workers w on w.id = p_preview_worker_id or
    (p_preview_worker_id is null and w.rut = lower(regexp_replace(p.rut, '[^0-9kK]', '', 'g')))
  left join public.commercial_workers c on c.id = w.coordinator_id and w.role = 'seller'
    and (c.role = 'coordinator' or (c.role = 'sales_manager' and c.id = w.manager_id))
  where p.id = (select auth.uid())
    and p.active and p.employment_status = 'active'
    and w.active and w.status = 'active'
    and (w.role in ('seller', 'coordinator') or (w.role = 'sales_manager' and w.team_name is not null))
    and ((p_preview_worker_id is not null and p.role = 'admin')
      or (p_preview_worker_id is null and p.role = w.role));
$$;
