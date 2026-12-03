-- Applied to production as migration 20261203181836.
-- Drop the retired LMS reporting view without cascading to any dependent objects.
drop view if exists public.lms_user_role_overview restrict;
