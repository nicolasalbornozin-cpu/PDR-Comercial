-- Keep the consolidated ranking imports limited to worker-level aggregates.
do $migration$
declare
  validator text := pg_get_functiondef('private.valid_worker_metrics(jsonb)'::regprocedure);
begin
  if strpos(validator, '  elsif item.key = ''zeroSales'' then') = 0 then
    raise exception 'No se reconoce el validador de métricas';
  end if;
  execute replace(validator, '  elsif item.key = ''zeroSales'' then',
    $validation$  elsif item.key = 'rankingCoordinator' then
   if item.val <> '1'::jsonb then return false; end if;
  elsif item.key = 'zeroSales' then$validation$);
end;
$migration$;

create or replace function private.sheet_ranking_v3(p_period text,p_mode text,p_target text,p_slot text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me public.commercial_workers;profile_role text;target_id text;result jsonb;
begin
 if not private.sheet_access() then raise exception 'Error 444';end if;
 select p.role,w.id into profile_role,target_id from public.profiles p left join public.commercial_workers w
 on w.rut=lower(regexp_replace(p.rut,'[^0-9kK]','','g')) where p.id=(select auth.uid());
 if p_target is not null then
  if profile_role<>'admin' and p_target is distinct from target_id then raise exception 'No autorizado';end if;
  target_id:=p_target;
 end if;
 if profile_role='admin' and p_target is null then target_id:=null;end if;
 select * into me from public.commercial_workers where id=target_id and active and status='active';
 if (me.id is null and profile_role<>'admin') or (p_target is not null and me.id is null) then raise exception 'Error 444';end if;
 if p_period is null or p_period not in ('annual','monthly') or p_mode is null or p_mode not in ('executives','teams','units')
  or p_slot is null or p_slot not in ('current','previous') or (p_period='annual' and (p_slot<>'current' or p_mode='units')) then
  raise exception 'Ranking inválido';
 end if;
 if not exists(select 1 from public.current_sheet_uploads c join public.sheet_metrics m on m.upload_id=c.upload_id
 where c.source='ranking_'||p_period and c.goal_slot=p_slot and m.metrics?'totalUf') then return '[]'::jsonb;end if;
 with published_groups as (
  select m.worker_id,m.metrics,
   (m.metrics->>case when p_period='annual' then 'homeAnnualGrossUf' else 'homeMonthlyGrossUf' end)::numeric as total,
   (m.metrics->>case when p_period='annual' then 'homeAnnualEmittedUf' else 'homeMonthlyEmittedUf' end)::numeric as emitted
  from public.current_sheet_uploads c join public.sheet_metrics m on m.upload_id=c.upload_id
  where c.source='ranking_'||p_period and c.goal_slot=p_slot
   and m.metrics ? (case when p_period='annual' then 'homeAnnualGrossUf' else 'homeMonthlyGrossUf' end)
 ), sellers as (
  select w.id,w.ranking_id,w.name,w.display_name,w.coordinator_id,w.manager_id,w.status,
   coalesce((m.metrics->>'totalUf')::numeric,0) as uf,coalesce((m.metrics->>'emittedUf')::numeric,0) as emitted
  from public.commercial_workers w
  left join public.current_sheet_uploads c on c.source='ranking_'||p_period and c.goal_slot=p_slot
  left join public.sheet_metrics m on m.upload_id=c.upload_id and m.worker_id=w.id
  where w.role='seller' and ((w.active and w.status='active') or w.status='course')
 ), entities as (
  select s.id,s.ranking_id,s.name,s.display_name,null::text as team_name,s.uf,s.emitted,
   s.id=target_id as is_current,'executive'::text as entity_type
  from sellers s where p_mode='executives' and s.status='active'
  and (me.id is null or me.role in ('seller','commercial_manager','sales_director')
   or me.role='coordinator' and s.coordinator_id=me.id or me.role='sales_manager' and s.manager_id=me.id)
  union all
  select w.id,w.ranking_id,
   case when p_period='annual' then w.name else coalesce(g.metrics->>'rankingTeamName',w.team_name,'Equipo sin nombre asignado') end,
   case when p_period='annual' then w.display_name end,
   coalesce(g.metrics->>'rankingTeamName',w.team_name),
   coalesce(g.total,sum(s.uf),0),coalesce(g.emitted,sum(s.emitted),0),
   (w.id=target_id or w.id=me.coordinator_id),case when p_period='annual' then 'coordinator' else 'team' end
  from public.commercial_workers w left join sellers s on s.coordinator_id=w.id
  left join published_groups g on g.worker_id=w.id
  where p_mode='teams' and (
   (p_period='annual' and (
    g.metrics ? 'rankingCoordinator'
    or (not exists(select 1 from published_groups where metrics ? 'rankingCoordinator') and w.role='coordinator' and w.active and w.status='active')
   ))
   or (p_period='monthly' and (
    g.metrics ? 'rankingTeamName'
    or (not exists(select 1 from published_groups where metrics ? 'rankingTeamName') and (
     (w.team_name is not null and exists(select 1 from published_groups))
     or (not exists(select 1 from published_groups) and w.role='coordinator' and w.active and w.status='active')
    ))
   ))
  )
  and (me.id is null or me.role in ('seller','coordinator','commercial_manager','sales_director')
   or me.role='sales_manager' and w.manager_id=me.id)
  group by w.id,w.ranking_id,w.team_name,g.metrics,g.total,g.emitted
  union all
  select w.id,w.ranking_id,u.name,null::text,u.name,g.total,g.emitted,
   (w.id=target_id or w.id=me.manager_id),'unit'::text
  from published_groups g join public.commercial_workers w on w.id=g.worker_id
  join (values ('124603005','PIONEROS'),('83624663','MATRIX'),('10368000k','OLIMPO')) u(rut,name) on u.rut=w.rut
  where p_mode='units' and w.role='sales_manager' and w.active and w.status='active'
 ), ranked as (select *,rank() over(order by uf desc) as position from entities)
 select coalesce(jsonb_agg(jsonb_build_object('userId',ranking_id,'name',name,'displayName',display_name,
  'entityType',entity_type,'teamName',team_name,'value',uf,'emittedValue',emitted,'notEmittedValue',greatest(uf-emitted,0),
  'position',position,'teamId',ranking_id,'avatar','','isCurrentUser',coalesce(is_current,false)) order by position,name),'[]'::jsonb)
 into result from ranked;
 return result;
end $$;
