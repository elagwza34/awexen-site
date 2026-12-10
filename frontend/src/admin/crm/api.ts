import { supabase } from '../../lib/supabase';
import type { CrmData } from './model';

export async function fetchRows<T>(table: string, order = 'created_at', primaryKey = 'id'): Promise<T[]> {
  if (!supabase) throw new Error('اتصال قاعدة البيانات غير مهيأ.');
  const rows: T[] = [];
  for (let offset=0;;offset+=500) {
    const {data,error} = await supabase.from(table).select('*').order(order,{ascending:false}).order(table === 'profiles' ? 'user_id' : primaryKey).range(offset,offset+499);
    if(error) throw error;
    rows.push(...(data ?? []) as T[]);
    if(!data || data.length < 500) return rows;
  }
}
export async function loadCrm(): Promise<CrmData> {
  if (!supabase) throw new Error("Supabase unavailable");
  const client = supabase;
  const loadMembers = async (): Promise<CrmData["members"]> => {
    const members: CrmData["members"] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await client.rpc("awexen_crm_assignment_members").order("user_id").range(offset, offset + 499);
      if (error) throw error;
      members.push(...(data ?? []));
      if (!data || data.length < 500) return members;
    }
  };
  const [clients,deals,tasks,activities,payments,contacts,members,invoices] = await Promise.all([
    fetchRows<CrmData['clients'][number]>('awexen_crm_client_directory'), fetchRows<CrmData['deals'][number]>('crm_deals'),
    fetchRows<CrmData['tasks'][number]>('crm_tasks'), fetchRows<CrmData['activities'][number]>('crm_activities'),
    fetchRows<CrmData['payments'][number]>('crm_payments'), fetchRows<CrmData['contacts'][number]>('crm_contacts'),
    loadMembers(),
    fetchRows<CrmData['invoices'][number]>('crm_invoices'),
  ]);
  return {clients,deals,tasks,activities,payments,contacts,invoices,members};
}

export async function loadCrmExport<T>(kind: "clients" | "deals"): Promise<T[]> {
  if (!supabase) throw new Error("Supabase unavailable");
  const rpc = kind === "clients" ? "awexen_crm_export_clients" : "awexen_crm_export_deals";
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await supabase.rpc(rpc).order("id").range(offset, offset + 499);
    if (result.error) throw result.error;
    rows.push(...(result.data ?? []) as T[]);
    if (!result.data || result.data.length < 500) return rows;
  }
}

export async function loadInvoicePrint(invoiceId: string): Promise<{
  invoice: CrmData["invoices"][number];
  client: CrmData["clients"][number];
  payments: CrmData["payments"];
}> {
  if (!supabase) throw new Error("Supabase unavailable");
  const { data, error } = await supabase.rpc("awexen_crm_print_invoice", { invoice_id: invoiceId });
  if (error) throw error;
  if (!data) throw new Error("Invoice unavailable");
  return data;
}
export async function saveRecord(table: string, values: Record<string,unknown>, id?: string) {
  if(!supabase) throw new Error('اتصال قاعدة البيانات غير مهيأ.');
  const query = id ? supabase.from(table).update(values).eq('id',id) : supabase.from(table).insert(values);
  const {data,error} = await query.select('id').single();
  if(error) throw error;
  if(!data) throw new Error('تعذر الحفظ. راجع صلاحيات حسابك.');
  return data.id as string;
}
export async function removePayment(id: string) {
  if(!supabase) throw new Error('اتصال قاعدة البيانات غير مهيأ.');
  const {error,data} = await supabase.from('crm_payments').delete().eq('id',id).select('id').single();
  if(error) throw error;
  if(!data) throw new Error('لم يتم إلغاء الدفعة. راجع صلاحيات حسابك.');
}

export async function updateClientsInBulk(ids: string[], operation: 'assign' | 'archive', assignee: string | null) {
  if (!supabase) throw new Error('Supabase unavailable');
  const { error } = await supabase.rpc('awexen_crm_bulk_clients', { targets: ids, operation, assignee });
  if (error) throw error;
}
