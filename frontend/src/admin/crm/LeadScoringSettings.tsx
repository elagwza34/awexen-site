import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '../../context/LanguageContext';
import { loadScoringSettings, saveScoringSettings, type LeadScoringSettings, type ScoreCategory } from './leadApi';
import { scoreCategories } from './LeadQualification';

const limits = { budget: 40, business: 25, orders: 20, timeline: 15 };
const thresholds: Record<ScoreCategory, readonly (readonly [string, string])[]> = {
  budget: [
    ['أقل من 10,000', 'Below 10,000'], ['10,000 إلى 15,000', '10,000 to 15,000'],
    ['أكثر من 15,000 إلى 25,000', 'Above 15,000 to 25,000'], ['أكثر من 25,000', 'Above 25,000'],
  ],
  business: [
    ['يخطط لنشاط جديد', 'Planning a new business'], ['بدأ مؤخرًا', 'Recently launched'],
    ['نشاط قائم بمبيعات', 'Established with sales'],
  ],
  orders: [
    ['أقل من 50', 'Below 50'], ['50 إلى 200', '50 to 200'], ['201 إلى 500', '201 to 500'], ['أكثر من 500', 'Above 500'],
  ],
  timeline: [
    ['استكشاف الأسعار', 'Exploring prices'], ['خلال شهر', 'Within a month'], ['جاهز للبدء فورًا', 'Ready to start now'],
  ],
};
const categories = Object.keys(thresholds) as ScoreCategory[];

function SettingsForm({ settings, onSaved }: { settings: LeadScoringSettings; onSaved: () => Promise<unknown> }) {
  const { lang } = useLanguage();
  const tr = (labels: readonly [string, string]) => labels[lang === 'en' ? 1 : 0];
  const [points, setPoints] = useState(settings.points);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await saveScoringSettings(points);
      await onSaved();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return <form className="crm-card" onSubmit={event => void submit(event)}>
    <h3>{tr(['قواعد تقييم العملاء المحتملين', 'Lead scoring rules'])}</h3>
    <p className="text-sm text-white/65">{tr(['تُطبّق القواعد عند حفظ تأهيل العميل في المرة التالية.', 'Rules apply the next time a lead’s qualification is saved.'])}</p>
    <div className="mt-3 grid gap-4 md:grid-cols-2">
      {categories.map(key => <fieldset className="crm-card" key={key} disabled={busy}>
        <legend className="px-2">{tr(scoreCategories[key])}</legend>
        {thresholds[key].map((label, index) => <label className="crm-field" key={index}>
          <span>{tr(label)}</span>
          <input className="admin-input" required type="number" min={0} max={limits[key]} step={1} value={points[key][index]}
            onChange={event => setPoints(current => ({ ...current, [key]: current[key].map((point, i) => i === index ? Number(event.target.value) : point) }))}/>
        </label>)}
      </fieldset>)}
    </div>
    {error && <p role="alert" className="crm-error">{tr(['تعذر حفظ القواعد', 'Could not save rules'])}</p>}
    <button type="submit" className="admin-button-primary mt-4" disabled={busy}>{tr(['حفظ القواعد', 'Save rules'])}</button>
  </form>;
}

export default function LeadScoringSettings({ userId }: { userId: string }) {
  const { lang } = useLanguage();
  const en = lang === 'en';
  const query = useQuery({ queryKey: ['crm-scoring-settings', userId], queryFn: loadScoringSettings });
  if (query.isLoading) return <p role="status" className="crm-empty">{en ? 'Loading rules…' : 'جارٍ تحميل القواعد…'}</p>;
  if (!query.data) return <p role="alert" className="crm-error">{en ? 'Could not load rules' : 'تعذر تحميل القواعد'}</p>;
  return <SettingsForm key={query.data.id} settings={query.data} onSaved={query.refetch}/>;
}
