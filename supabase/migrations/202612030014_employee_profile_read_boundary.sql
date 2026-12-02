begin;

-- Keep identity routing and the owner directory available. Delegated readers
-- use the employee directory RPC, which returns only eligible targets.
create policy awexen_profiles_self_or_owner
on public.profiles as restrictive for select to public
using (user_id = (select auth.uid()) or (select public.has_awexen_role(array['owner'])));

-- CRM needs assignment labels, not access to employee or customer profiles.
create function public.awexen_crm_assignment_members()
returns table(user_id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.full_name from public.profiles p
  where p.is_active and p.role in ('owner','admin','support')
    and (select public.awexen_has_all_permissions('clients', array['view','view_sensitive']));
$$;
revoke all on function public.awexen_crm_assignment_members() from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_assignment_members() to authenticated;

commit;
