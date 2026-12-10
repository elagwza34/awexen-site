begin;
revoke execute on function public.awexen_meta_enqueue(jsonb), public.awexen_meta_claim(),
  public.awexen_meta_finish(text,uuid,jsonb,text,boolean) from service_role;
commit;
