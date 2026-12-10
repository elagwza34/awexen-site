import { useLanguage } from '../../context/LanguageContext';
import type { LeadProfile } from './leadApi';
import { isOverdue, money, summarize, today, type CrmData } from './model';

export default function CrmOverview({ data, profiles, canReadFinance, onLeads, onFollowUps }: {
  data: CrmData;
  profiles: ReadonlyMap<string, LeadProfile>;
  canReadFinance: boolean;
  onLeads: () => void;
  onFollowUps: () => void;
}) {
  const { lang } = useLanguage();
  const tr = (ar: string, en: string) => lang === 'en' ? en : ar;
  const active = data.clients.filter(client => !client.archived_at);
  const leads = active.filter(client => ['lead', 'qualified', 'lost'].includes(client.stage));
  const stage = (id: string) => profiles.get(id)?.qualification_state;
  const assigned = leads.filter(lead => lead.owner_id).length;
  const hot = leads.filter(lead => profiles.get(lead.id)?.classification === 'hot').length;
  const qualified = leads.filter(lead => stage(lead.id) === 'qualified' || (!stage(lead.id) && lead.stage === 'qualified')).length;
  const open = data.tasks.filter(task => task.status === 'open');
  const dueToday = open.filter(task => task.due_date === today()).length;
  const overdue = open.filter(task => isOverdue(task)).length;
  const stats = summarize(data.deals, data.payments);
  return <div className="crm-card-grid">
    <section className="crm-card">
      <h3>{tr('صندوق العملاء المحتملين', 'Lead inbox')}</h3>
      <dl className="crm-details">
        <div><dt>{tr('العملاء المحتملون', 'Leads')}</dt><dd>{leads.length}</dd></div>
        <div><dt>{tr('مؤهلون', 'Qualified')}</dt><dd>{qualified}</dd></div>
        <div><dt>{tr('ساخنون', 'Hot')}</dt><dd>{hot}</dd></div>
        <div><dt>{tr('بلا مسؤول', 'Unassigned')}</dt><dd>{leads.length - assigned}</dd></div>
      </dl>
      <button type="button" className="admin-button-secondary self-start" onClick={onLeads}>{tr('عرض العملاء المحتملين', 'View leads')}</button>
    </section>
    <section className="crm-card">
      <h3>{tr('المتابعات', 'Follow-ups')}</h3>
      <dl className="crm-details">
        <div><dt>{tr('مفتوحة', 'Open')}</dt><dd>{open.length}</dd></div>
        <div><dt>{tr('تُستحق اليوم', 'Due today')}</dt><dd>{dueToday}</dd></div>
        <div><dt>{tr('متأخرة', 'Overdue')}</dt><dd>{overdue}</dd></div>
        <div><dt>{tr('سجلات العملاء النشطة', 'Active client records')}</dt><dd>{active.length}</dd></div>
      </dl>
      <button type="button" className="admin-button-secondary self-start" onClick={onFollowUps}>{tr('عرض المتابعات', 'View follow-ups')}</button>
    </section>
    {canReadFinance && <section className="crm-card">
      <h3>{tr('المبيعات والتحصيل', 'Sales and collections')}</h3>
      <dl className="crm-details">
        <div><dt>{tr('الفرص المفتوحة', 'Open opportunities')}</dt><dd>{money(stats.pipeline)}</dd></div>
        <div><dt>{tr('الصفقات المكتسبة', 'Won deal value')}</dt><dd>{money(stats.won)}</dd></div>
        <div><dt>{tr('التحصيل', 'Collections')}</dt><dd>{money(stats.paid)}</dd></div>
        <div><dt>{tr('متبقي التحصيل', 'Outstanding')}</dt><dd>{money(stats.outstanding)}</dd></div>
      </dl>
    </section>}
  </div>;
}
