begin;

create function public.awexen_read_installment_policy()
returns setof public.pricing_settings
language plpgsql stable set search_path=''
as $$
begin
  if not public.awexen_has_permission('pricing','view') then
    raise exception 'Pricing view permission required' using errcode='42501';
  end if;
  return query select p.* from public.pricing_settings p where p.id=1;
end;
$$;
revoke all on function public.awexen_read_installment_policy() from public, anon, authenticated, service_role;
grant execute on function public.awexen_read_installment_policy() to authenticated;

commit;
