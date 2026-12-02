begin;

create function public.awexen_crm_print_invoice(invoice_id uuid)
returns jsonb language plpgsql stable set search_path=''
as $$
declare result jsonb;
begin
  if not public.awexen_has_all_permissions('clients',array['view','view_sensitive','view_financial','export']) then
    raise exception 'Invoice export permission required' using errcode='42501';
  end if;
  select jsonb_build_object('invoice',to_jsonb(i),'client',to_jsonb(c),'payments',coalesce((
    select jsonb_agg(to_jsonb(p)) from public.crm_payments p where p.invoice_id=i.id
  ),'[]'::jsonb))
  into result
  from public.crm_invoices i join public.awexen_crm_client_directory c on c.id=i.client_id
  where i.id=awexen_crm_print_invoice.invoice_id;
  return result;
end;
$$;
revoke all on function public.awexen_crm_print_invoice(uuid) from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_print_invoice(uuid) to authenticated;

create function private.awexen_check_client_intake_source()
returns trigger language plpgsql set search_path=''
as $$
declare allowed boolean := false;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op='UPDATE' and new.origin_table is not distinct from old.origin_table
    and new.origin_id is not distinct from old.origin_id then return new; end if;
  if new.origin_table is null and new.origin_id is null then return new; end if;

  case new.origin_table
    when 'contact_messages' then
      allowed := public.awexen_has_all_permissions('messages',array['view','view_sensitive'])
        and exists (select 1 from public.contact_messages m where m.id::text=new.origin_id);
    when 'initiative_applications' then
      allowed := public.awexen_has_all_permissions('initiative',array['view','view_sensitive'])
        and exists (select 1 from public.initiative_applications i where i.id::text=new.origin_id);
    when 'quote_requests' then
      allowed := public.awexen_has_all_permissions('quotes',array['view','view_sensitive','view_financial'])
        and exists (select 1 from public.quote_requests q where q.id::text=new.origin_id and q.deleted_at is null);
    else null;
  end case;
  if allowed is distinct from true then
    raise exception 'Client intake source unavailable' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function private.awexen_check_client_intake_source() from public, anon, authenticated, service_role;
create trigger awexen_check_client_intake_source before insert or update of origin_table, origin_id on public.clients
for each row execute function private.awexen_check_client_intake_source();

commit;
