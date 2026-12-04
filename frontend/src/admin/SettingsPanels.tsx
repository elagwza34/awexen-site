import { useCallback, useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { defaultAdminSettings, readStoredSettings, writeStoredSettings, type AdminSettings } from "../lib/admin";
import { supabase } from "../lib/supabase";

const managedSettings = new Set<keyof AdminSettings>(["analyticsId", "metaPixelId", "googleTagId", "customHead"]);

const inputClass = "mt-1.5 w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 py-2.5 text-[12px] text-white outline-none focus:border-brand-500";

const dbToForm = (row: Record<string, unknown>): AdminSettings => ({
  name: String(row.name ?? defaultAdminSettings.name),
  brandAr: String(row.brand_ar ?? defaultAdminSettings.brandAr),
  tagline: String(row.tagline ?? defaultAdminSettings.tagline),
  description: String(row.description ?? defaultAdminSettings.description),
  address: String(row.address ?? defaultAdminSettings.address),
  email: String(row.email ?? defaultAdminSettings.email),
  phones: String(row.phones ?? defaultAdminSettings.phones),
  hours: String(row.hours ?? defaultAdminSettings.hours),
  whatsapp: String(row.whatsapp ?? defaultAdminSettings.whatsapp),
  instagram: String(row.instagram ?? defaultAdminSettings.instagram),
  facebook: String(row.facebook ?? defaultAdminSettings.facebook),
  tiktok: String(row.tiktok ?? defaultAdminSettings.tiktok),
  primaryColor: String(row.primary_color ?? defaultAdminSettings.primaryColor),
  seoTitle: String(row.seo_title ?? defaultAdminSettings.seoTitle),
  seoDescription: String(row.seo_description ?? defaultAdminSettings.seoDescription),
  canonicalUrl: String(row.canonical_url ?? defaultAdminSettings.canonicalUrl),
  analyticsId: String(row.analytics_id ?? defaultAdminSettings.analyticsId),
  metaPixelId: String(row.meta_pixel_id ?? defaultAdminSettings.metaPixelId),
  googleTagId: String(row.google_tag_id ?? defaultAdminSettings.googleTagId),
  customHead: String(row.custom_head ?? defaultAdminSettings.customHead),
});

export function SiteSettingsPanel({ canEdit, canViewSensitive, canManage }: {
  canEdit: boolean; canViewSensitive: boolean; canManage: boolean;
}) {
  const [form, setForm] = useState<AdminSettings>({ ...defaultAdminSettings, ...readStoredSettings() });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    if (supabase) {
      const { data, error } = await supabase.rpc("awexen_read_site_settings");
      if (error) setMessage(error.message);
      if (data) setForm(dbToForm(data));
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const set = (key: keyof AdminSettings) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !canEdit) return;
    setSaving(true);
    setMessage(null);
    const payload = {
      name: form.name,
      brand_ar: form.brandAr,
      tagline: form.tagline,
      description: form.description,
      address: form.address,
      email: form.email,
      phones: form.phones,
      hours: form.hours,
      whatsapp: form.whatsapp,
      instagram: form.instagram,
      facebook: form.facebook,
      tiktok: form.tiktok,
      primary_color: form.primaryColor,
      seo_title: form.seoTitle,
      seo_description: form.seoDescription,
      canonical_url: form.canonicalUrl,
      ...(canViewSensitive && canManage ? {
        analytics_id: form.analyticsId,
        meta_pixel_id: form.metaPixelId,
        google_tag_id: form.googleTagId,
      } : {}),
    };

    if (supabase) {
      const { error } = await supabase.rpc("awexen_save_site_settings", { patch: payload });
      if (error) {
        setMessage(error.message);
        setSaving(false);
        return;
      }
    }
    const stored = readStoredSettings();
    writeStoredSettings(canViewSensitive && canManage ? form : {
      ...form,
      analyticsId: stored.analyticsId ?? defaultAdminSettings.analyticsId,
      metaPixelId: stored.metaPixelId ?? defaultAdminSettings.metaPixelId,
      googleTagId: stored.googleTagId ?? defaultAdminSettings.googleTagId,
      customHead: stored.customHead ?? defaultAdminSettings.customHead,
    });
    window.dispatchEvent(new Event("awexen-settings-updated"));
    setMessage("تم حفظ إعدادات الموقع.");
    setSaving(false);
  };

  const fields: Array<{ key: keyof AdminSettings; label: string; type?: string; wide?: boolean }> = [
    { key: "name", label: "اسم الموقع" }, { key: "brandAr", label: "الاسم العربي" },
    { key: "tagline", label: "السطر التعريفي", wide: true }, { key: "description", label: "وصف الشركة", type: "textarea", wide: true },
    { key: "email", label: "البريد" }, { key: "phones", label: "أرقام الهاتف" },
    { key: "address", label: "العنوان", wide: true }, { key: "hours", label: "ساعات العمل", wide: true },
    { key: "whatsapp", label: "WhatsApp" }, { key: "instagram", label: "Instagram" }, { key: "facebook", label: "Facebook" }, { key: "tiktok", label: "TikTok" },
    { key: "seoTitle", label: "عنوان SEO الافتراضي", wide: true }, { key: "seoDescription", label: "وصف SEO الافتراضي", type: "textarea", wide: true },
    { key: "canonicalUrl", label: "Canonical URL", wide: true }, { key: "analyticsId", label: "Google Analytics" },
    { key: "googleTagId", label: "Google Tag Manager" }, { key: "metaPixelId", label: "Meta Pixel" },
  ];

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center justify-between border-b border-white/8 pb-4">
        <div><h2 className="text-[17px] font-extrabold">إعدادات الموقع</h2><p className="mt-1 text-[11.5px] text-white/45">الهوية، التواصل، بيانات SEO وأكواد القياس.</p></div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-white/40" />}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {fields.filter((field) => canViewSensitive || !managedSettings.has(field.key)).map((field) => (
          <label key={field.key} className={`text-[11px] font-bold text-white/65 ${field.wide ? "md:col-span-2" : ""}`}>
            {field.label}
            {field.type === "textarea" ? <textarea disabled={!canEdit} rows={4} value={form[field.key]} onChange={set(field.key)} className={`${inputClass} resize-y leading-6`} /> : <input disabled={!canEdit || (managedSettings.has(field.key) && !canManage)} value={form[field.key]} onChange={set(field.key)} className={inputClass} dir={field.key === "canonicalUrl" ? "ltr" : undefined} />}
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-white/8 pt-4">
        <p className={`text-[11px] ${message?.startsWith("تم") ? "text-emerald-300" : "text-red-300"}`}>{message}</p>
        <button disabled={saving || loading || !canEdit} className="admin-button-primary">{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}حفظ الإعدادات</button>
      </div>
    </form>
  );
}

export function PricingSettingsPanel({ canEdit }: { canEdit: boolean }) {
  const [form, setForm] = useState({ installments_enabled: true, installment_markup_percent: 30, installment_count: 3 });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    void supabase.rpc("awexen_read_installment_policy").maybeSingle().then(({ data, error }) => {
      if (error) setMessage(error.message);
      const row = data as Partial<typeof form> | null;
      if (row) setForm({ installments_enabled: Boolean(row.installments_enabled), installment_markup_percent: Number(row.installment_markup_percent), installment_count: Number(row.installment_count) });
    });
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !canEdit) return;
    setSaving(true);
    const { error } = await supabase.rpc("awexen_update_installment_policy", {
      enabled: form.installments_enabled,
      markup: form.installment_markup_percent,
      installments: form.installment_count,
    });
    setMessage(error ? error.message : "تم تحديث سياسة التقسيط.");
    setSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <fieldset disabled={!canEdit} className="space-y-5">
      <div className="border-b border-white/8 pb-4"><h2 className="text-[17px] font-extrabold">التسعير والتقسيط</h2><p className="mt-1 text-[11.5px] text-white/45">الإعداد الحالي ينعكس مباشرة على قسم الأسعار وتسجيل الكورسات.</p></div>
      <label className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.02] p-4 text-[12px] font-bold text-white/70">إتاحة التقسيط<input type="checkbox" checked={form.installments_enabled} onChange={(event) => setForm((current) => ({ ...current, installments_enabled: event.target.checked }))} className="h-4 w-4 accent-orange-500" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] font-bold text-white/65">نسبة الزيادة على السعر الأساسي %<input min="0" max="100" type="number" value={form.installment_markup_percent} onChange={(event) => setForm((current) => ({ ...current, installment_markup_percent: Number(event.target.value) }))} className={inputClass} /></label>
        <label className="text-[11px] font-bold text-white/65">عدد الدفعات<input min="2" max="24" type="number" value={form.installment_count} onChange={(event) => setForm((current) => ({ ...current, installment_count: Number(event.target.value) }))} className={inputClass} /></label>
      </div>
      <div className="rounded-xl border border-brand-500/20 bg-brand-500/[0.05] p-4 text-[11.5px] leading-6 text-white/60">مثال: سعر أساسي 10,000 مع زيادة {form.installment_markup_percent}% يصبح إجمالي التقسيط {(10000 * (1 + form.installment_markup_percent / 100)).toLocaleString("en-US")} على {form.installment_count} دفعات.</div>
      <div className="flex items-center justify-between border-t border-white/8 pt-4"><p className={`text-[11px] ${message?.startsWith("تم") ? "text-emerald-300" : "text-red-300"}`}>{message}</p><button disabled={saving} className="admin-button-primary">{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}حفظ</button></div>
      </fieldset>
    </form>
  );
}
