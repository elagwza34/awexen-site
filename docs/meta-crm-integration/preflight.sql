begin read only;
select to_regnamespace('private'), to_regclass('public.clients');
select column_name, data_type from information_schema.columns
where table_schema='public' and table_name='clients' order by ordinal_position;
select indexdef from pg_indexes where schemaname='public' and tablename='clients';
select policyname, cmd, roles from pg_policies where schemaname='public' and tablename='clients';
select version, name from supabase_migrations.schema_migrations order by version desc;
select count(*) as existing_clients from public.clients;
rollback;
