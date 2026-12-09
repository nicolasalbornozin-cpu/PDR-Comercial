alter table public.news_articles add column video_aspect_ratio numeric
  check (video_aspect_ratio between 0.2 and 5);

create table private.news_video_likes (
  article_id bigint not null references public.news_articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (article_id, user_id)
);
alter table private.news_video_likes enable row level security;
revoke all on private.news_video_likes from public,anon,authenticated;

create function private.news_video_reaction(p_article_id bigint, p_liked boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid := (select auth.uid());
begin
  if viewer is null or not private.can_read_news() or not exists(
    select from public.news_articles where id=p_article_id and active and video_path is not null
  ) then
    raise exception 'Video no disponible' using errcode='42501';
  end if;
  if p_liked is true then
    insert into private.news_video_likes(article_id,user_id) values(p_article_id,viewer)
    on conflict (article_id,user_id) do nothing;
  elsif p_liked is false then
    delete from private.news_video_likes where article_id=p_article_id and user_id=viewer;
  end if;
  return (select jsonb_build_object('count',count(*),'liked',coalesce(bool_or(user_id=viewer),false))
          from private.news_video_likes where article_id=p_article_id);
end;
$$;

create function public.news_video_reaction(p_article_id bigint,p_liked boolean default null) returns jsonb
language sql security invoker set search_path='' as $$
  select private.news_video_reaction(p_article_id,p_liked);
$$;
revoke all on function private.news_video_reaction(bigint,boolean), public.news_video_reaction(bigint,boolean) from public,anon,authenticated;
grant execute on function private.news_video_reaction(bigint,boolean), public.news_video_reaction(bigint,boolean) to authenticated;
