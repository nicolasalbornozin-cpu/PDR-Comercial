-- Open the existing onboarding flow to Haidis and her active direct reports.
create or replace function private.registration_turn_allowed(p_rut text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from private.registration_rollout cfg where cfg.singleton and (
   not cfg.enabled
   or exists(select from public.profiles p where p.rut=p_rut)
   or exists(select from public.registration_controls c where c.rut=p_rut and c.enabled
      and c.audiovisual_name is not null and private.roster_exception(c.rut,'audiovisual'))
   or exists(select from public.commercial_workers w
      left join public.commercial_workers coordinator on coordinator.id=w.coordinator_id and coordinator.role='coordinator'
      where w.rut=p_rut and (w.role='sales_manager' or private.roster_exception(w.rut,w.role)
        or (w.role='coordinator' and (w.id=cfg.coordinator_id or translate(upper(trim(w.team_name)),'É','E')='FENIX'))
        or (w.role='seller' and (coordinator.id=cfg.coordinator_id or translate(upper(trim(coordinator.team_name)),'É','E')='FENIX'))
        or (w.active and w.status='active' and (
          (w.role='coordinator' and w.id='261211793')
          or (w.role='seller' and coordinator.id='261211793' and coordinator.active and coordinator.status='active')
        ))))
 ));
$$;
