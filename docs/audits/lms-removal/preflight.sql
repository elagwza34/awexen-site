-- Read-only preflight. Reconcile this metadata with the removal migration.
begin read only;

with targets(name) as (values
  ('public.courses_livemeeting'), ('public.courses_courseinstructor'),
  ('public.courses_cohort'), ('public.courses_lesson'), ('public.courses_module'),
  ('public.courses_courseversion'), ('public.courses_course'),
  ('public.learning_enrollment'), ('public.learning_entitlement'),
  ('public.learning_learningevent'), ('public.learning_lessonprogress'),
  ('public.learning_courseprogress'), ('public.commerce_coursebooking'),
  ('public.course_enrollments'), ('public.courses'), ('private.lms_auth_identity'),
  ('public.organizations_membership'), ('public.organizations_department'),
  ('public.lms_catalog_sync_status')
)
select name, to_regclass(name) is not null as exists_on_target,
  pg_describe_object(d.classid, d.objid, d.objsubid) as dependent_object,
  d.deptype
from targets
left join pg_depend d on d.refclassid = 'pg_class'::regclass and d.refobjid = to_regclass(name)
order by name, dependent_object;

select n.nspname as schema_name, p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
  pg_describe_object(d.classid, d.objid, d.objsubid) as dependent_object
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.refclassid = 'pg_proc'::regclass and d.refobjid = p.oid
where n.nspname in ('private', 'public')
  and (p.proname ~ '^lms_' or p.proname in (
    'awexen_email_on_course_enrollment', 'awexen_email_on_course_booking', 'awexen_email_on_booking_proof'
  ))
order by schema_name, p.proname, arguments, dependent_object;

select b.id, b.public, count(o.name) as storage_metadata_rows
from storage.buckets b
left join storage.objects o on o.bucket_id = b.id
where b.id in ('course-images', 'payment-proofs')
group by b.id, b.public;

select module, count(*) as permissions
from private.awexen_permissions
group by module
order by module;

rollback;
