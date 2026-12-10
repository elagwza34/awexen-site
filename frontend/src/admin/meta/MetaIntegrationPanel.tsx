import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useLanguage } from "../../context/LanguageContext";
import { getAnalyticsConfig } from "../../lib/admin";
import { AWEXEN_META_PIXEL_ID } from "../../lib/metaPixel";
import { supabase } from "../../lib/supabase";
import { TRACKING_RELEASE_APPROVED } from "../../lib/trackingPolicy";
import { cairoDay, metaRpc } from "./api";

const callback = "https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook";
const targets = { leads: "1631113988238356", insights: "1044956577958486", connection: "1109924035547597" };
type SyncKind = keyof typeof targets;
type Flag = "reconciliation_enabled" | "insights_enabled" | "website_enabled" | "crm_enabled";
type Stream = "webhook" | "website" | "crm";
type FormMapping = { form_id: string; field_mapping: Record<string, string> };
const formFields = [
  ["name", "الاسم", "Name"], ["phone", "الهاتف", "Phone"], ["email", "البريد الإلكتروني", "Email"],
  ["company", "النشاط التجاري", "Company"], ["website", "صفحة النشاط", "Business page"],
  ["category", "الفئة", "Category"], ["business_status", "حالة النشاط", "Business status"],
  ["monthly_orders", "الطلبات الشهرية", "Monthly orders"], ["budget", "الميزانية", "Budget"],
  ["timeline", "موعد التنفيذ", "Timeline"],
] as const;
type Operations = {
  settings: Record<"reconciliation_enabled" | "insights_enabled", boolean>;
  conversion: Record<"website_enabled" | "crm_enabled", boolean>;
  last_lead: string | null;
  last_conversion: string | null;
  conversion_health: { stream: string; state: string; last_attempt_at: string; last_success_at: string | null }[];
  forms: FormMapping[];
  sync_jobs: { id: string; kind: SyncKind; status: "pending" | "done" | "dead"; failure: string | null; row_count: number; created_at: string }[];
  failures: { id: string; stream: Stream; failure: string | null; attempts: number; event_time: string }[];
};
type Health = {
  lead_intake_enabled: boolean;
  signing_configured: boolean;
  retrieval_configured: boolean;
  insights_configured: boolean;
  website_capi_configured: boolean;
  crm_capi_configured: boolean;
};

async function loadHealth() {
  if (!supabase) throw new Error("Database unavailable");
  const { data, error } = await supabase.functions.invoke<Health>("meta-leads-webhook/health", { method: "GET" });
  if (error || !data) throw error ?? new Error("Status unavailable");
  return data;
}

export default function MetaIntegrationPanel({ userId }: { userId: string }) {
  const { lang } = useLanguage();
  const cache = useQueryClient();
  const key = ["meta-operations", userId];
  const status = useQuery({ queryKey: key, queryFn: () => metaRpc<Operations>("awexen_meta_operations_state"), refetchInterval: 20_000 });
  const health = useQuery({ queryKey: ["meta-configuration", userId], queryFn: loadHealth, refetchInterval: 60_000 });
  const [first, setFirst] = useState(() => cairoDay(-7));
  const [last, setLast] = useState(() => cairoDay(-1));
  const [feedback, setFeedback] = useState("");
  const t = (ar: string, en: string) => lang === "ar" ? ar : en;
  const mutation = useMutation({
    mutationFn: async ({ name, args }: { name: string; args: Record<string, unknown> }) => {
      setFeedback("");
      const result = await metaRpc(name, args);
      if (result === false) throw new Error("Event cannot be retried");
    },
    onSuccess: async () => {
      setFeedback(t("تم تحديث الحالة.", "Request saved."));
      await cache.invalidateQueries({ queryKey: key });
    },
    onError: () => setFeedback(t("تعذر تنفيذ الطلب. تحقق من الحالة والإعدادات.", "Request failed. Check the current status and configuration.")),
  });
  const [reconciliationForm, setReconciliationForm] = useState(targets.leads);
  const start = (kind: SyncKind) => mutation.mutate({
    name: "awexen_meta_start_sync",
    args: { sync_kind: kind, target_id: kind === "leads" ? reconciliationForm : targets[kind], first_day: kind === "connection" ? cairoDay(-1) : first,
      last_day: kind === "connection" ? cairoDay(-1) : last },
  });
  const data = status.data;
  const h = health.data;
  const flags = data ? { ...data.settings, ...data.conversion } : null;
  const flagsInfo: { key: Flag; label: string; configured: boolean }[] = [
    { key: "reconciliation_enabled", label: t("استيراد العملاء السابقين", "Historical lead reconciliation"), configured: h?.lead_intake_enabled === true && h.retrieval_configured },
    { key: "insights_enabled", label: t("مزامنة إنفاق الإعلانات", "Ad spend synchronization"), configured: h?.insights_configured === true },
    { key: "website_enabled", label: t("أحداث الموقع عبر CAPI", "Website CAPI"), configured: h?.website_capi_configured === true },
    { key: "crm_enabled", label: t("نتائج المبيعات عبر CAPI", "CRM conversion feedback"), configured: h?.crm_capi_configured === true },
  ];
  const kinds = { leads: t("استيراد سابق", "Historical leads"), insights: t("إنفاق الإعلانات", "Ad spend"), connection: t("اتصال الصفحة", "Page connection") };
  const states = { pending: t("قيد الانتظار", "Pending"), done: t("مكتمل", "Complete"), dead: t("فشل", "Failed") };
  const date = (value?: string | null) => value ? new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(value)) : t("غير متاح", "Unavailable");
  const pixelConfigured = getAnalyticsConfig().metaPixelId === AWEXEN_META_PIXEL_ID;
  return <section className="crm-card space-y-4">
    <h3>{t("تكامل Meta", "Meta integration")}</h3>
    <dl className="grid gap-2 sm:grid-cols-2">
      <div><dt>{t("رابط Webhook", "Webhook callback")}</dt><dd dir="ltr" className="break-all text-sm">{callback}</dd></div>
      <div><dt>Meta Pixel</dt><dd>{AWEXEN_META_PIXEL_ID} · {pixelConfigured && TRACKING_RELEASE_APPROVED ? t("مفعّل عند الموافقة", "Enabled with consent") : t("بانتظار اعتماد الإعداد", "Awaiting release configuration")}</dd>
        <Link className="crm-text-button" to="/awexen?section=settings">{t("إعدادات الموقع", "Site settings")}</Link></div>
      <div><dt>{t("آخر استلام ناجح", "Last successful lead import")}</dt><dd>{date(data?.last_lead)}</dd></div>
      <div><dt>{t("آخر إرسال ناجح", "Last successful conversion")}</dt><dd>{date(data?.last_conversion)}</dd></div>
      <div><dt>{t("استقبال العملاء", "Lead intake")}</dt><dd>{h ? (h.lead_intake_enabled && h.signing_configured && h.retrieval_configured ? t("الإعداد موجود", "Configuration present") : t("متوقف أو الإعداد غير مكتمل", "Disabled or missing configuration")) : t("غير متاح", "Unavailable")}</dd></div>
    </dl>
    {status.isPending && <p role="status">{t("جارٍ تحميل حالة التكامل…", "Loading integration status…")}</p>}
    {(status.isError || health.isError) && <p role="alert">{t("تعذر تحميل بعض بيانات التكامل.", "Some integration status is unavailable.")}</p>}
    {flags && <fieldset className="space-y-2">
      <legend>{t("إعدادات المزامنة والإرسال", "Synchronization and delivery settings")}</legend>
      {flagsInfo.map(flag => <label className="flex items-center gap-2" key={flag.key}>
        <input type="checkbox" checked={flags[flag.key]} disabled={mutation.isPending || (!flag.configured && !flags[flag.key])}
          onChange={event => mutation.mutate({ name: "awexen_meta_set_operations", args: { flag: flag.key, enabled: event.target.checked } })} />
        {flag.label}{!flag.configured && <small className="text-white/60">{t("الإعداد غير مؤكد", "Configuration unverified")}</small>}
      </label>)}
    </fieldset>}
    {data && <>
      <FormMappingEditor forms={data.forms} busy={mutation.isPending} save={(formId, mapping) =>
        mutation.mutate({ name: "awexen_meta_save_form", args: { target_form: formId, mapping } })} />
      <div>
        <h4>{t("حالة إرسال الأحداث", "Conversion delivery health")}</h4>
        {data.conversion_health.length === 0 && <p>{t("بانتظار أول تشغيل.", "Waiting for the first worker run.")}</p>}
        {data.conversion_health.map(item => <div className="crm-report-row" key={item.stream}>
          <span>{item.stream} · {item.state}</span><span>{date(item.last_attempt_at)}</span>
        </div>)}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label>{t("من", "From")} <input className="admin-input" type="date" value={first} max={last} min={cairoDay(-89)} onChange={e => setFirst(e.target.value)} /></label>
        <label>{t("إلى", "To")} <input className="admin-input" type="date" value={last} min={first} max={cairoDay()} onChange={e => setLast(e.target.value)} /></label>
        <button className="admin-button-secondary" type="button" disabled={mutation.isPending || !h?.retrieval_configured} onClick={() => start("connection")}>{t("اختبار اتصال الصفحة", "Test Page connection")}</button>
        <label>{t("نموذج الاستيراد", "Reconciliation form")} <select className="admin-input" value={reconciliationForm} onChange={e => setReconciliationForm(e.target.value)}>
          {!data.forms.some(form => form.form_id === reconciliationForm) && <option value={reconciliationForm}>—</option>}
          {data.forms.map(form => <option key={form.form_id} value={form.form_id}>{form.form_id}</option>)}
        </select></label>
        <button className="admin-button-secondary" type="button" disabled={mutation.isPending || !first || !last || first > last || !flags?.reconciliation_enabled ||
          !data.forms.some(form => form.form_id === reconciliationForm)} onClick={() => start("leads")}>{t("مطابقة العملاء السابقين", "Reconcile historical leads")}</button>
        <button className="admin-button-secondary" type="button" disabled={mutation.isPending || !first || !last || first > last || !flags?.insights_enabled} onClick={() => start("insights")}>{t("مزامنة الإنفاق", "Sync ad spend")}</button>
      </div>
      <p role="status">{feedback}</p>
      <div>
        <h4>{t("آخر عمليات المزامنة", "Recent sync jobs")}</h4>
        {data.sync_jobs.length === 0 && <p>{t("لا توجد عمليات مزامنة.", "No sync jobs.")}</p>}
        {data.sync_jobs.map(job => <div className="crm-report-row" key={job.id}>
          <span>{kinds[job.kind]} · {date(job.created_at)}</span><span>{states[job.status]} · {job.failure ?? job.row_count}</span>
        </div>)}
      </div>
      <div>
        <h4>{t("الإرسال والاستيراد المتعذر", "Failed deliveries and imports")}</h4>
        {data.failures.length === 0 && <p>{t("لا توجد أحداث فاشلة.", "No failed events.")}</p>}
        {data.failures.map(event => <div className="crm-report-row" key={`${event.stream}:${event.id}`}>
          <span>{event.stream} · {event.failure} · {date(event.event_time)} · {event.attempts}</span>
          <button className="crm-text-button" type="button" disabled={mutation.isPending}
            onClick={() => mutation.mutate({ name: "awexen_meta_retry_failed", args: { event_stream: event.stream, event_identifier: event.id } })}>{t("إعادة المحاولة", "Retry")}</button>
        </div>)}
      </div>
    </>}
  </section>;
}

function FormMappingEditor({ forms, busy, save }: {
  forms: FormMapping[];
  busy: boolean;
  save: (formId: string, mapping: Record<string, string>) => void;
}) {
  const { lang } = useLanguage();
  const [formId, setFormId] = useState(targets.leads);
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const mapping = draft ?? forms.find(form => form.form_id === formId)?.field_mapping ?? {};
  const t = (ar: string, en: string) => lang === "ar" ? ar : en;
  return <details className="crm-card">
    <summary>{t("ربط حقول نماذج Meta", "Meta Instant Form field mapping")}</summary>
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      save(formId, Object.fromEntries(Object.entries(mapping).map(([field, value]) => [field, value.trim()]).filter(([, value]) => value)));
    }}>
      <label className="crm-field">{t("معرّف نموذج Meta", "Meta form ID")}
        <input className="admin-input" value={formId} required pattern="[0-9]{1,30}" maxLength={30} dir="ltr" list="crm-meta-form-ids"
          onChange={event => { setFormId(event.target.value); setDraft(null); }} />
        <datalist id="crm-meta-form-ids">{forms.map(form => <option key={form.form_id} value={form.form_id} />)}</datalist>
      </label>
      <p className="text-sm text-white/60">{t("أدخل المفاتيح الفعلية من Meta. يجب السماح بمعرّف النموذج أيضًا في إعدادات الخادم.", "Enter the exact field keys from Meta. The form ID must also be permitted in the server configuration.")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {formFields.map(([field, ar, en]) => <label className="crm-field" key={field}>{t(ar, en)}
          <input className="admin-input" value={mapping[field] ?? ""} dir="auto" maxLength={200} required={field === "name"}
            onChange={event => setDraft({ ...mapping, [field]: event.target.value })} />
        </label>)}
      </div>
      <button className="admin-button-secondary" type="submit" disabled={busy}>{t("حفظ ربط الحقول", "Save field mapping")}</button>
    </form>
  </details>;
}

export function MetaFeedbackEligibility({ clientId }: { clientId: string }) {
  const { lang } = useLanguage();
  const cache = useQueryClient();
  const key = ["meta-crm-feedback", clientId];
  const [confirmed, setConfirmed] = useState(false);
  const t = (ar: string, en: string) => lang === "ar" ? ar : en;
  const status = useQuery({
    queryKey: key, queryFn: () => metaRpc<boolean>("awexen_meta_feedback_eligible", { target_client: clientId }),
  });
  const mutation = useMutation({
    mutationFn: (enabled: boolean) => metaRpc("awexen_meta_set_feedback_eligibility", { target_client: clientId, enabled }),
    onSuccess: async () => { setConfirmed(false); await cache.invalidateQueries({ queryKey: key }); },
  });
  return <section className="crm-card">
    <h4>{t("مشاركة نتائج المبيعات مع Meta", "Share sales outcomes with Meta")}</h4>
    {status.isPending && <p>{t("جارٍ التحميل…", "Loading…")}</p>}
    {(status.isError || mutation.isError) && <p role="alert">{t("تعذر تحديث إعداد المشاركة.", "Could not update sharing eligibility.")}</p>}
    {status.data === false && <label className="flex items-center gap-2">
      <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      {t("أؤكد وجود أساس قانوني موثق لمشاركة نتائج هذا العميل مع Meta.", "I confirm a documented lawful basis to share this lead’s outcomes with Meta.")}
    </label>}
    {typeof status.data === "boolean" && <button className="admin-button-secondary" type="button"
      disabled={mutation.isPending || (!status.data && !confirmed)} onClick={() => mutation.mutate(!status.data)}>
      {status.data ? t("إيقاف المشاركة", "Disable sharing") : t("السماح بالمشاركة", "Allow sharing")}
    </button>}
  </section>;
}
