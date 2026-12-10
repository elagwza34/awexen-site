import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '../../context/LanguageContext';
import { loadLeadMeta, saveLead, type Classification, type LeadProfile, type QualificationState } from './leadApi';
import { dateLabel, type Client } from './model';

export const scoreLabels: Record<Classification, readonly [string, string]> = {
  hot: ['ساخن', 'Hot'],
  warm: ['مهتم', 'Warm'],
  potential: ['واعد', 'Potential'],
  cold: ['بارد', 'Cold'],
};

export const qualificationLabels: Record<QualificationState, readonly [string, string]> = {
  pending: ['قيد المراجعة', 'Pending review'],
  qualified: ['مؤهل', 'Qualified'],
  unqualified: ['غير مؤهل', 'Unqualified'],
};

export const scoreCategories = {
  budget: ['الميزانية بالجنيه', 'Budget in EGP'],
  business: ['حالة النشاط', 'Business status'],
  orders: ['الطلبات الشهرية', 'Monthly orders'],
  timeline: ['موعد التنفيذ', 'Implementation timeline'],
} as const;

const businessOptions = {
  planning: ['يخطط لنشاط جديد', 'Planning a new business'],
  recent: ['بدأ مؤخرًا', 'Recently launched'],
  trading: ['نشاط قائم بمبيعات', 'Established with sales'],
} as const;
const timelineOptions = {
  exploring: ['استكشاف الأسعار', 'Exploring prices'],
  month: ['خلال شهر', 'Within a month'],
  immediate: ['جاهز للبدء فورًا', 'Ready to start now'],
} as const;
const metaAnswerLabels: Record<string, readonly [string, string]> = {
  business_status: scoreCategories.business,
  monthly_orders: scoreCategories.orders,
  budget: scoreCategories.budget,
  timeline: scoreCategories.timeline,
  category: ['فئة النشاط', 'Business category'],
};

export default function LeadQualification({ client, profile, userId, canEdit, onSaved }: {
  client: Client;
  profile?: LeadProfile;
  userId: string;
  canEdit: boolean;
  onSaved: () => Promise<void>;
}) {
  const { lang } = useLanguage();
  const en = lang === 'en';
  const tr = (labels: readonly [string, string]) => labels[en ? 1 : 0];
  const [budget, setBudget] = useState(String(profile?.budget_egp ?? ''));
  const [business, setBusiness] = useState(profile?.business_status ?? '');
  const [orders, setOrders] = useState(String(profile?.monthly_orders ?? ''));
  const [timeline, setTimeline] = useState(profile?.implementation_timeline ?? '');
  const [state, setState] = useState<QualificationState>(profile?.qualification_state
    ?? (client.stage === 'qualified' ? 'qualified' : 'pending'));
  const [reason, setReason] = useState(profile?.qualification_reason ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const meta = useQuery({
    queryKey: ['crm-meta-lead', userId, client.id],
    queryFn: () => loadLeadMeta(client.id),
    enabled: client.source === 'meta_lead_ads',
  });
  const noAnswer = tr(['غير معروف', 'Unknown']);
  const editable = canEdit && !client.archived_at;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editable || busy) return;
    setBusy(true);
    setError(false);
    try {
      await saveLead({
        target_client: client.id,
        budget: budget === '' ? null : Number(budget),
        business: business || null,
        orders: orders === '' ? null : Number(orders),
        timeline: timeline || null,
        state,
        reason,
      });
      await onSaved();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return <div className="space-y-4">
    <form className="crm-card" onSubmit={event => void submit(event)}>
      <div className="crm-section-heading">
        <h3>{tr(['تأهيل العميل المحتمل', 'Lead qualification'])}</h3>
        <span className="crm-badge">{profile?.classification ? `${profile.score}/100 · ${tr(scoreLabels[profile.classification])}` : tr(['لا توجد درجة بعد', 'Score unavailable'])}</span>
      </div>
      <fieldset disabled={!editable || busy} className="grid gap-3 sm:grid-cols-2">
        <label className="crm-field"><span>{tr(scoreCategories.budget)}</span><input className="admin-input" type="number" min="0" max="999999999999.99" step="0.01" value={budget} onChange={event => setBudget(event.target.value)}/></label>
        <label className="crm-field"><span>{tr(scoreCategories.business)}</span><select className="admin-input" value={business} onChange={event => setBusiness(event.target.value)}>
          <option value="">{noAnswer}</option>{Object.entries(businessOptions).map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
        </select></label>
        <label className="crm-field"><span>{tr(scoreCategories.orders)}</span><input className="admin-input" type="number" min="0" max="100000000" step="1" value={orders} onChange={event => setOrders(event.target.value)}/></label>
        <label className="crm-field"><span>{tr(scoreCategories.timeline)}</span><select className="admin-input" value={timeline} onChange={event => setTimeline(event.target.value)}>
          <option value="">{noAnswer}</option>{Object.entries(timelineOptions).map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
        </select></label>
        <label className="crm-field"><span>{tr(['قرار التأهيل', 'Qualification decision'])}</span><select className="admin-input" value={state} onChange={event => setState(event.target.value as QualificationState)}>
          {Object.entries(qualificationLabels).map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
        </select></label>
        <label className="crm-field"><span>{tr(['سبب القرار', 'Decision reason'])}</span><input className="admin-input" value={reason} required={state === 'unqualified'} maxLength={500} onChange={event => setReason(event.target.value)}/></label>
      </fieldset>
      {error && <p role="alert" className="crm-error">{tr(['تعذر حفظ التأهيل. تحقق من البيانات والصلاحيات.', 'Could not save qualification. Check the inputs and permissions.'])}</p>}
      <dl className="crm-details mt-4">
        {Object.entries(scoreCategories).map(([key, label]) => <div key={key}>
          <dt>{tr(label)}</dt><dd>{profile?.breakdown[key as keyof LeadProfile['breakdown']] ?? noAnswer}</dd>
        </div>)}
      </dl>
      {editable && <button className="admin-button-primary mt-4" type="submit" disabled={busy}>{busy ? tr(['جارٍ الحفظ...', 'Saving…']) : tr(['حفظ التأهيل والدرجة', 'Save qualification and score'])}</button>}
    </form>
    {meta.isLoading && <p role="status" className="crm-empty">{tr(['جارٍ تحميل بيانات Meta…', 'Loading Meta data…'])}</p>}
    {meta.error && <p role="alert" className="crm-error">{tr(['تعذر تحميل بيانات Meta', 'Could not load Meta data'])}</p>}
    {meta.data && <section className="crm-card">
      <h3>{tr(['بيانات نموذج Meta', 'Meta form details'])}</h3>
      <dl className="crm-details">
        {Object.entries(metaAnswerLabels).map(([key, label]) => <div key={key}><dt>{tr(label)}</dt><dd>{meta.data?.answers[key] ?? noAnswer}</dd></div>)}
        <div><dt>{tr(['وقت الإرسال', 'Submitted'])}</dt><dd>{dateLabel(meta.data.submitted_at)}</dd></div>
        <div><dt>{tr(['معرّف النموذج', 'Form ID'])}</dt><dd dir="ltr">{meta.data.form_id}</dd></div>
        <div><dt>{tr(['معرّف الحملة', 'Campaign ID'])}</dt><dd dir="ltr">{meta.data.campaign_id ?? noAnswer}</dd></div>
        <div><dt>{tr(['معرّف مجموعة الإعلانات', 'Ad set ID'])}</dt><dd dir="ltr">{meta.data.adset_id ?? noAnswer}</dd></div>
        <div><dt>{tr(['معرّف الإعلان', 'Ad ID'])}</dt><dd dir="ltr">{meta.data.ad_id ?? noAnswer}</dd></div>
      </dl>
    </section>}
  </div>;
}
