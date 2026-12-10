import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';

type Filters = {
  owner: string;
  stage: string;
  source: string;
  classification: string;
  qualification: string;
  showArchived: boolean;
};

function load(key: string): Filters | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!value || typeof value.showArchived !== 'boolean' ||
      !['owner', 'stage', 'source', 'classification', 'qualification'].every(field => typeof value[field] === 'string')) return null;
    return value;
  } catch {
    return null;
  }
}

export default function SavedClientFilters({ userId, list, filters, onRestore }: {
  userId: string;
  list: string;
  filters: Filters;
  onRestore: (filters: Filters) => void;
}) {
  const { lang } = useLanguage();
  const key = `awexen-crm-filters:${userId}:${list}`;
  const [saved, setSaved] = useState(() => load(key));
  const [message, setMessage] = useState('');
  const t = (ar: string, en: string) => lang === 'ar' ? ar : en;
  function write(next: Filters | null) {
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setSaved(next);
      setMessage(next ? t('تم حفظ عوامل التصفية على هذا الجهاز.', 'Filters saved on this device.') : t('تم حذف الفلتر المحفوظ.', 'Saved filters cleared.'));
    } catch {
      setMessage(t('تعذر حفظ عوامل التصفية على هذا الجهاز.', 'Could not save filters on this device.'));
    }
  }
  return <div className="crm-actions">
    <button className="crm-text-button" type="button" onClick={() => write(filters)}>{t('حفظ الفلتر', 'Save filters')}</button>
    {saved && <>
      <button className="crm-text-button" type="button" onClick={() => onRestore(saved)}>{t('تطبيق الفلتر المحفوظ', 'Apply saved filters')}</button>
      <button className="crm-text-button" type="button" onClick={() => write(null)}>{t('حذف الفلتر المحفوظ', 'Clear saved filters')}</button>
    </>}
    {message && <span role="status" className="text-xs">{message}</span>}
  </div>;
}
