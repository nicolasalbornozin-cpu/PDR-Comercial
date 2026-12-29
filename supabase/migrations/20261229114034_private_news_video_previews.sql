begin;

create policy news_video_previews_staff_read on storage.objects for select to authenticated
  using (
    bucket_id = 'news-videos'
    and (select private.can_read_news())
    and exists (
      select 1 from public.news_articles article
      where article.active
        and replace(article.video_path, 'articles/', 'previews/') = storage.objects.name
    )
  );

commit;
