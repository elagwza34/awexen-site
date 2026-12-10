import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { loadLinkedQuotation, loadStageHistory } from './leadApi';
import { dateLabel, labelFor, money, type Client, type Deal } from './model';

export function DealHistory({ clientId, deals, userId, nameFor, stages }: {
  clientId: string;
  deals: Deal[];
  userId: string;
  nameFor: (userId: string | null) => string;
  stages: readonly (readonly [string,string,number])[];
}) {
  const { lang } = useLanguage();
  const en = lang === 'en';
  const history = useQuery({
    queryKey: ['crm-deal-stage-history', userId, clientId],
    queryFn: () => loadStageHistory(clientId),
  });
  if (history.isLoading) return <p role="status" className="crm-empty">{en ? 'Loading stage history…' : 'جارٍ تحميل سجل المراحل…'}</p>;
  if (history.error) return <p role="alert" className="crm-error">{en ? 'Could not load stage history' : 'تعذر تحميل سجل المراحل'}</p>;
  if (!history.data?.length) return null;
  const stageLabel = (stage: string) => labelFor(stages, stage);
  return <section className="crm-card">
    <h3>{en ? 'Deal stage history' : 'سجل مراحل الصفقات'}</h3>
    <ul className="space-y-3">
      {history.data.map(event => <li key={event.id} className="crm-report-row">
        <div>
          <strong>{deals.find(deal => deal.id === event.deal_id)?.title ?? (en ? 'Deal' : 'صفقة')}</strong>
          <p>{event.previous_stage ? `${stageLabel(event.previous_stage)} → ` : ''}{stageLabel(event.stage)} · {nameFor(event.actor_id)}</p>
          {event.reason && <p>{event.reason}</p>}
        </div>
        <time dateTime={event.created_at}>{dateLabel(event.created_at)}</time>
      </li>)}
    </ul>
  </section>;
}

export function LinkedQuotation({ client, userId }: { client: Client; userId: string }) {
  const { lang } = useLanguage();
  const en = lang === 'en';
  const quote = useQuery({
    queryKey: ['crm-client-quote', userId, client.origin_id],
    enabled: client.origin_table === 'quote_requests' && Boolean(client.origin_id),
    queryFn: () => loadLinkedQuotation(client.origin_id!),
  });
  if (quote.isLoading) return <p role="status" className="crm-empty">{en ? 'Loading quotation…' : 'جارٍ تحميل عرض السعر…'}</p>;
  if (quote.error) return <p role="alert" className="crm-error">{en ? 'Could not load quotation' : 'تعذر تحميل عرض السعر'}</p>;
  if (!quote.data) return null;
  return <section className="crm-card">
    <div className="crm-section-heading">
      <h3>{en ? 'Related quotation' : 'عرض السعر المرتبط'} #{client.origin_id}</h3>
      <Link className="admin-button-secondary" to="/awexen?section=quotes">{en ? 'Quotation inbox' : 'طلبات عروض الأسعار'}</Link>
    </div>
    <dl className="crm-details">
      <div><dt>{en ? 'Status' : 'الحالة'}</dt><dd>{quote.data.status}</dd></div>
      <div><dt>{en ? 'Quoted amount' : 'القيمة'}</dt><dd>{quote.data.quoted_amount === null ? '—' : money(quote.data.quoted_amount)}</dd></div>
      <div><dt>{en ? 'Sent on' : 'تاريخ الإرسال'}</dt><dd>{dateLabel(quote.data.quote_sent_at)}</dd></div>
    </dl>
  </section>;
}
