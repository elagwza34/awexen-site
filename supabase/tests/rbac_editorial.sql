do $$
begin
  if to_regprocedure('public.awexen_dashboard_permissions()') is null
    or not exists (select 1 from pg_trigger where tgrelid = 'public.blog_posts'::regclass and tgname = 'awexen_editorial_publish')
    or not exists (select 1 from pg_trigger where tgrelid = 'public.jobs'::regclass and tgname = 'awexen_editorial_publish')
  then
    raise exception 'Expected dashboard permissions and editorial publication guards';
  end if;
end;
$$;
