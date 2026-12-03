-- Production retirement recorded in the Supabase ledger as 20261203181139.
-- This destructive migration targets the legacy CMS schema and preserves shared organization and Auth data.
begin;
create temporary table lms_removal_shared_counts on commit drop as select (select count(*) from auth.users) as users, (select count(*) from public.clients) as clients, (select count(*) from public.crm_payments) as payments, (select count(*) from public.quote_requests) as quotes, (select count(*) from public.portfolio_projects) as portfolio, (select count(*) from public.organizations_membership) as memberships, (select count(*) from public.audit_auditevent) as audit;


-- LMS authorization must no longer grant access to shared portfolio content.
-- Preserve the existing non-LMS public portfolio policy.
alter policy "admin manage portfolio" on public.portfolio_projects
using (public.has_awexen_role(array['owner','admin','editor']))
with check (public.has_awexen_role(array['owner','admin','editor']));

-- Retire the quote inbox's payment-review dependency and preserve CMS access.
drop policy if exists "Allow admins to read quote_requests" on public.quote_requests;
create policy "Allow admins to read quote_requests" on public.quote_requests
for select to authenticated using (public.has_awexen_role(array['owner','admin','support']));
drop policy if exists "Allow admins to update quote_requests" on public.quote_requests;
create policy "Allow admins to update quote_requests" on public.quote_requests
for update to authenticated using (public.has_awexen_role(array['owner','admin','support']))
with check (public.has_awexen_role(array['owner','admin','support']));
drop policy if exists "Allow admins to delete quote_requests" on public.quote_requests;
revoke delete on public.quote_requests from public, anon, authenticated;

alter policy "Allow admins to read initiative_applications" on public.initiative_applications using (public.has_awexen_role(array['owner','admin','support']));
alter policy "Allow admins to update initiative_applications" on public.initiative_applications using (public.has_awexen_role(array['owner','admin','support'])) with check (public.has_awexen_role(array['owner','admin','support']));
drop policy if exists "LMS users read own memberships" on public.organizations_membership;
drop trigger if exists on_auth_user_sync_awexen_lms on auth.users;
drop policy if exists "LMS users read own account" on public.accounts_user;
drop policy if exists "LMS users read their organizations" on public.organizations_organization;
revoke select on public.accounts_user, public.organizations_organization from anon, authenticated;

-- Retain audit rows and their organization and actor foreign keys.
create function private.awexen_preserve_legacy_audit()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'Audit events are append-only' using errcode = '55000';
end;
$$;
revoke all on function private.awexen_preserve_legacy_audit() from public, anon, authenticated, service_role;
drop trigger if exists audit_events_are_append_only on public.audit_auditevent;
create trigger audit_events_are_append_only
before update or delete on public.audit_auditevent
for each row execute function private.awexen_preserve_legacy_audit();

drop policy if exists "Learners and admins read payment proofs" on storage.objects;
drop policy if exists "Learners read own payment proofs" on storage.objects;
drop policy if exists "Learners upload own payment proofs" on storage.objects;
drop policy if exists "Learners replace own payment proofs" on storage.objects;

alter policy "public read awexen media" on storage.objects
using (bucket_id = 'portfolio-media');
alter policy "authenticated upload own awexen media" on storage.objects
with check (bucket_id = 'portfolio-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "authenticated update own awexen media" on storage.objects
using (bucket_id = 'portfolio-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'portfolio-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "authenticated delete own awexen media" on storage.objects
using (bucket_id = 'portfolio-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Bucket contents and bucket removal use the Storage API separately.
create policy awexen_retired_storage_boundary on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id not in ('course-images', 'payment-proofs'))
with check (bucket_id not in ('course-images', 'payment-proofs'));

delete from private.awexen_employee_permissions where module in ('courses','lms','approvals','enrollments');
delete from private.awexen_role_permissions where module in ('courses','lms','approvals','enrollments');
delete from private.awexen_system_permissions where module in ('courses','lms','approvals','enrollments');
delete from private.awexen_permissions where module in ('courses','lms','approvals','enrollments');

drop trigger if exists organizations_membership_sync_learning_role on public.organizations_membership;
drop view if exists public.lms_catalog_sync_status restrict;
-- A single RESTRICT operation permits internal foreign keys and rejects any
-- dependency from outside this reviewed list.
drop table if exists
  public.courses_livemeeting, public.courses_courseinstructor,
  public.courses_cohort, public.courses_lesson, public.courses_module,
  public.courses_courseversion, public.courses_course,
  public.learning_enrollment, public.learning_entitlement,
  public.learning_learningevent, public.learning_lessonprogress,
  public.learning_courseprogress, public.commerce_coursebooking,
  public.course_enrollments, public.courses, private.lms_auth_identity restrict;

alter table public.accounts_user drop column if exists learning_role restrict;
alter table public.site_settings
  drop column if exists zoom_api_key restrict,
  drop column if exists zoom_api_secret restrict,
  drop column if exists zoom_account_id restrict,
  drop column if exists google_meet_credentials restrict,
  drop column if exists google_calendar_api_key restrict;

-- Select signatures from the catalog so deployed overloads of the known
-- routines are removed together, while unlisted dependencies abort the transaction.
do $$
declare
  targets text;
begin
  select string_agg(format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)), ', ')
  into targets
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname = 'public' and p.proname in (
    'lms_can_manage_portfolio', 'lms_can_review_payments', 'lms_edge_audit', 'lms_edge_context',
    'lms_edge_create_booking', 'lms_edge_create_course', 'lms_edge_create_version',
    'lms_edge_enroll_student', 'lms_edge_record_progress', 'lms_edge_review_booking',
    'lms_edge_submit_payment_proof', 'lms_edge_sync_course_catalog', 'lms_edge_transition_enrollment',
    'lms_edge_version_action', 'lms_edge_write_course_instructor', 'lms_has_org_role',
    'lms_is_instructor', 'lms_user_id', 'awexen_email_on_course_enrollment',
    'awexen_email_on_course_booking', 'awexen_email_on_booking_proof'
  )) or (n.nspname = 'private' and p.proname in (
    'lms_actor', 'lms_actor_has_org_role', 'lms_assert_org_role', 'lms_audit',
    'lms_course_catalog_sync', 'lms_create_enrollment', 'lms_enrollment_has_access',
    'lms_ensure_catalog_course', 'lms_mirror_courses_to_lms', 'lms_payment_phone',
    'lms_rebuild_course_progress', 'lms_refresh_learning_role', 'lms_reject_append_only_change',
    'lms_sync_auth_user', 'lms_sync_auth_user_trigger', 'lms_sync_membership_learning_role'
  ));
  if targets is not null then execute 'drop function ' || targets || ' restrict'; end if;
end;
$$;


do $verify$ begin
if not exists (select 1 from lms_removal_shared_counts where users=(select count(*) from auth.users) and clients=(select count(*) from public.clients) and payments=(select count(*) from public.crm_payments) and quotes=(select count(*) from public.quote_requests) and portfolio=(select count(*) from public.portfolio_projects) and memberships=(select count(*) from public.organizations_membership) and audit=(select count(*) from public.audit_auditevent)) then raise exception 'Shared data count changed'; end if;
end $verify$;
commit;
