import { useState, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { savePipelineStages, type PipelineStage } from './leadApi';

export default function PipelineSettings({ stages, onSaved }: {
  stages: PipelineStage[];
  onSaved: () => Promise<unknown>;
}) {
  const { lang } = useLanguage();
  const tr = (ar: string, en: string) => lang === 'en' ? en : ar;
  const [values, setValues] = useState(stages);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const update = (key: string, patch: Partial<PipelineStage>) =>
    setValues(current => current.map(stage => stage.key === key ? { ...stage, ...patch } : stage));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await savePipelineStages(values);
      await onSaved();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return <form className="crm-card" onSubmit={event => void save(event)}>
    <h3>{tr('إعدادات خط المبيعات','Pipeline settings')}</h3>
    <p>{tr('غيّر أسماء المراحل وترتيبها واحتمال الإغلاق الافتراضي.', 'Set stage names, display order and default closing probabilities.')}</p>
    <fieldset className="space-y-3" disabled={busy}>
      {values.map(stage => <fieldset key={stage.key} className="grid gap-2 rounded border border-white/15 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="px-2">{lang === 'en' ? stage.label_en : stage.label_ar}</legend>
        <label className="crm-field"><span>{tr('الاسم بالعربية','Arabic name')}</span><input className="admin-input" dir="rtl" required maxLength={80} value={stage.label_ar} onChange={event=>update(stage.key,{label_ar:event.target.value})}/></label>
        <label className="crm-field"><span>{tr('الاسم بالإنجليزية','English name')}</span><input className="admin-input" dir="ltr" required maxLength={80} value={stage.label_en} onChange={event=>update(stage.key,{label_en:event.target.value})}/></label>
        <label className="crm-field"><span>{tr('الترتيب','Order')}</span><input className="admin-input" type="number" required min={1} max={999} value={stage.position} onChange={event=>update(stage.key,{position:Number(event.target.value)})}/></label>
        <label className="crm-field"><span>{tr('احتمال الإغلاق %','Closing probability %')}</span><input className="admin-input" type="number" required min={0} max={100}
          readOnly={['lost','unqualified','won'].includes(stage.key)} value={stage.default_probability}
          onChange={event=>update(stage.key,{default_probability:Number(event.target.value)})}/></label>
      </fieldset>)}
    </fieldset>
    {error && <p className="crm-error" role="alert">{tr('تعذر حفظ المراحل. تحقق من أن ترتيب كل مرحلة مختلف.', 'Could not save stages. Check that each stage has a unique position.')}</p>}
    <button className="admin-button-primary self-start" type="submit" disabled={busy}>{tr('حفظ المراحل','Save stages')}</button>
  </form>;
}
