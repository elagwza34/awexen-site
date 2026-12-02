create table public.quote_requests (
  id bigint primary key, name text, email text, status text,
  quoted_amount numeric, deleted_at timestamptz, deleted_by uuid, deletion_reason text
);
alter table public.quote_requests enable row level security;
grant select, update on public.quote_requests to authenticated;
create policy "Allow admins to read quote_requests" on public.quote_requests for select to authenticated using (true);
create policy "Allow admins to update quote_requests" on public.quote_requests for update to authenticated using (true);
create policy "Allow admins to read admin_deletion_log" on public.admin_deletion_log for select to authenticated using (public.awexen_can_delete_records());
