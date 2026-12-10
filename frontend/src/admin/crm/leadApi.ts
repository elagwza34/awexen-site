import { supabase } from '../../lib/supabase';
import { fetchRows } from './api';

export type Classification = 'hot' | 'warm' | 'potential' | 'cold';
export type QualificationState = 'pending' | 'qualified' | 'unqualified';
export type ScoreCategory = 'budget' | 'business' | 'orders' | 'timeline';
export type ScoreRules = Record<ScoreCategory, number[]>;
export type LeadProfile = {
  client_id: string;
  budget_egp: number | null;
  business_status: string | null;
  monthly_orders: number | null;
  implementation_timeline: string | null;
  qualification_state: QualificationState;
  qualification_reason: string;
  score: number | null;
  classification: Classification | null;
  scoring_version: string;
  breakdown: Record<ScoreCategory, number | null>;
  updated_at: string;
};

type LeadMetaDetails = {
  form_id: string;
  campaign_id: string | null;
  adset_id: string | null;
  ad_id: string | null;
  submitted_at: string;
  answers: Record<string, string | null>;
};

export function loadLeadProfiles() {
  return fetchRows<LeadProfile>('crm_lead_profiles', 'client_id', 'client_id');
}

export type LeadInput = {
  target_client: string;
  budget: number | null;
  business: string | null;
  orders: number | null;
  timeline: string | null;
  state: QualificationState;
  reason: string;
};

export async function saveLead(input: LeadInput) {
  if (!supabase) throw new Error('Supabase unavailable');
  const { error } = await supabase.rpc('awexen_crm_save_lead', input);
  if (error) throw error;
}

export async function loadLeadMeta(id: string): Promise<LeadMetaDetails | null> {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data, error } = await supabase.rpc('awexen_crm_meta_lead_details', { target_client: id });
  if (error) throw error;
  return data;
}

export type LeadScoringSettings = { id: string; points: ScoreRules; updated_at: string };
export async function loadScoringSettings(): Promise<LeadScoringSettings> {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data, error } = await supabase.rpc('awexen_crm_scoring_settings');
  if (error) throw error;
  return data;
}

export async function saveScoringSettings(points: ScoreRules) {
  if (!supabase) throw new Error('Supabase unavailable');
  const { error } = await supabase.rpc('awexen_crm_set_scoring_settings', { points });
  if (error) throw error;
}

export type PipelineStage = {
  key: string;
  label_ar: string;
  label_en: string;
  position: number;
  default_probability: number;
};

export async function loadPipelineStages(): Promise<PipelineStage[]> {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data, error } = await supabase.from('crm_pipeline_stages')
    .select('key,label_ar,label_en,position,default_probability').order('position').order('key');
  if (error) throw error;
  return data ?? [];
}

export async function savePipelineStages(stages: PipelineStage[]) {
  if (!supabase) throw new Error('Supabase unavailable');
  const { error } = await supabase.rpc('awexen_crm_set_pipeline_stages', { stages });
  if (error) throw error;
}

export type StageHistory = {
  id: string;
  deal_id: string;
  previous_stage: string | null;
  stage: string;
  actor_id: string | null;
  reason: string | null;
  created_at: string;
};

export async function loadStageHistory(clientId: string): Promise<StageHistory[]> {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data, error } = await supabase.from('crm_deal_stage_history')
    .select('id, deal_id, previous_stage, stage, actor_id, reason, created_at')
    .eq('client_id', clientId).order('created_at', { ascending: false }).order('id').limit(50);
  if (error) throw error;
  return data ?? [];
}

export type LinkedQuotation = { id: number; status: string; quoted_amount: number | null; quote_sent_at: string | null };
export async function loadLinkedQuotation(id: string): Promise<LinkedQuotation | null> {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data, error } = await supabase.from('quote_requests').select('id,status,quoted_amount,quote_sent_at')
    .eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw error;
  return data;
}
