begin;
update private.meta_conversion_settings set website_enabled=false,crm_enabled=false;
update private.meta_sync_settings set reconciliation_enabled=false,insights_enabled=false;
revoke execute on function public.awexen_meta_enqueue(jsonb),public.awexen_meta_claim(),
  public.awexen_meta_finish(text,uuid,jsonb,text,boolean),public.awexen_meta_sync_claim(),
  public.awexen_meta_sync_finish(uuid,uuid,text,jsonb,text,boolean) from service_role;
revoke execute on function public.awexen_meta_capi_claim(text),
  public.awexen_meta_capi_finish(uuid,uuid,text,boolean),public.awexen_meta_capi_authorize(uuid,uuid),
  public.awexen_meta_capi_health(text,text) from service_role;
commit;
