import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import ManagedOptions from "./ManagedOptions";

type Option = { id: number; label_ar: string; label_en: string; sort_order: number };

export type ManagedSelectProps = {
  name: string;
  label: string;
  table: string;
  labelKey: string;
  valueKey?: string;
  managerLabel?: string;
  value: string;
  required?: boolean;
  canManage?: boolean;
  onChange: (value: string) => void;
  /**
   * بيتنادى لما الاختيار يتغير، عشان الحقول التانية (زي الإنجليزي)
   * تقدر تتملى أوتوماتيك من نفس الاختيار.
   */
  onPick?: (labelAr: string, labelEn: string) => void;
};

/**
 * drop-down يقرأ خياراته من جدول، وتحته قسم لإضافة عناصر جديدة أو
 * حذفها من غير ما تغادر الصفحة.
 */
export default function ManagedSelect({
  name,
  label,
  table,
  labelKey,
  valueKey,
  managerLabel,
  value,
  required,
  canManage = true,
  onChange,
  onPick,
}: ManagedSelectProps) {
  const [rows, setRows] = useState<Option[]>([]);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from(table)
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });
    setRows((data ?? []) as Option[]);
  }, [table]);

  useEffect(() => {
    void load();
  }, [load]);

  // لما يختار عنصر، بنمشي للقيمة الإنجليزية المقابلة له مرة واحدة.
  // بنعمل sync مؤقت عشان لو المستخدم عدّل الإنجليزي بإيده بعد كده
  // مايتكتبش فوقه تاني لما الـ load يخلص.
  const handlePick = (labelAr: string) => {
    onChange(labelAr);
    if (!onPick) return;
    const match = rows.find((row) => row.label_ar === labelAr);
    if (!match?.label_en) return;
    setSyncing(true);
    onPick(labelAr, match.label_en);
    window.setTimeout(() => setSyncing(false), 0);
  };

  return (
    <div>
      <select
        name={name}
        aria-label={label}
        required={required}
        value={value ?? ""}
        onChange={(event) => handlePick(event.target.value)}
        className="w-full rounded-xl border border-white/10 bg-ink-950 px-3 py-2.5 text-[12px] text-white outline-none focus:border-brand-500"
      >
        <option value="">— اختر —</option>
        {rows.map((row) => (
          <option key={row.id} value={row.label_ar}>{row.label_ar}</option>
        ))}
      </select>
      {syncing && <p className="mt-1 text-[10px] text-white/35">الاسم بالإنجليزي اتملّى تلقائيًا.</p>}
      {canManage && <ManagedOptions
        table={table}
        labelKey={labelKey}
        valueKey={valueKey}
        label={managerLabel ?? "إدارة العناصر"}
        onPick={handlePick}
        onChanged={load}
      />}
    </div>
  );
}
