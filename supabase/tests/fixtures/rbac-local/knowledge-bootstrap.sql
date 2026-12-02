create table public.ai_knowledge (id integer primary key, status text not null, file_path text);
alter table public.ai_knowledge enable row level security;
grant select on public.ai_knowledge to anon, authenticated;
grant insert, update, delete on public.ai_knowledge to authenticated;
create policy "public read knowledge" on public.ai_knowledge for select using (true);
create policy "admin manage ai_knowledge" on public.ai_knowledge for all to authenticated using (true) with check (true);
