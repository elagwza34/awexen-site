import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "../../context/LanguageContext";
import { cairoDay, metaRpc } from "./api";

type Stats = { leads: number; qualified: number; won: number; won_revenue: number | null };
type Campaign = Stats & {
  campaign_id: string; currency: string | null; spend: number | null;
  cost_per_lead: number | null; cost_per_qualified_lead: number | null;
  acquisition_cost: number | null; roas: number | null;
};
type Report = Stats & {
  qualification_rate: number | null; sales_conversion_rate: number | null; spend_coverage: boolean;
  sources: (Stats & { source: string })[];
  campaigns: Campaign[];
};

export default function MarketingAnalyticsPanel({ userId }: { userId: string }) {
  const { lang } = useLanguage();
  const [first, setFirst] = useState(() => cairoDay(-7));
  const [last, setLast] = useState(() => cairoDay(-1));
  const [range, setRange] = useState(() => ({ first_day: cairoDay(-7), last_day: cairoDay(-1) }));
  const query = useQuery({
    queryKey: ["crm-marketing-report", userId, range],
    queryFn: () => metaRpc<Report>("awexen_crm_marketing_report", range),
  });
  const t = (ar: string, en: string) => lang === "ar" ? ar : en;
  const unavailable = t("غير متاح", "Unavailable");
  const n = (input: number | null, suffix = "") => input === null ? unavailable : `${new Intl.NumberFormat(lang).format(input)}${suffix}`;
  const r = query.data;
  return <section className="crm-card space-y-3">
    <h3>{t("إسناد التسويق", "Marketing attribution")}</h3>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setRange({ first_day: first, last_day: last }); }}>
      <label>{t("من", "From")} <input className="admin-input" type="date" required value={first} max={last} onChange={e => setFirst(e.target.value)} /></label>
      <label>{t("إلى", "To")} <input className="admin-input" type="date" required value={last} min={first} max={cairoDay()} onChange={e => setLast(e.target.value)} /></label>
      <button className="admin-button-secondary" type="submit">{t("تطبيق", "Apply")}</button>
    </form>
    {query.isPending && <p role="status">{t("جارٍ تحميل التحليلات…", "Loading analytics…")}</p>}
    {query.isError && <p role="alert">{t("تعذر تحميل التحليلات. اختر فترة لا تتجاوز ٩٠ يومًا.", "Could not load analytics. Choose a range of up to 90 days.")}</p>}
    {r && <>
      <div className="crm-stats">
        {[[t("العملاء المحتملون", "Leads"), n(r.leads)], [t("نسبة التأهيل", "Qualification rate"), n(r.qualification_rate, "%")],
          [t("نسبة التحويل إلى مبيعات", "Sales conversion rate"), n(r.sales_conversion_rate, "%")],
          [t("تحصيل الصفقات الرابحة", "Won deal collections"), n(r.won_revenue, " EGP")]].map(([label, value]) =>
          <div key={label} className="crm-stat"><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <p className="text-sm text-white/60">{t("تُحسب النتائج لمجموعة العملاء الواردين خلال الفترة. الإيراد هو المبالغ المحصّلة حتى نهاية الفترة.", "Results cover leads acquired in this period. Revenue uses recorded collections through the end date.")}</p>
      <section aria-label={t("المصادر", "Sources")}>
        <h4>{t("المصادر", "Sources")}</h4>
        {r.sources.map(s => <div className="crm-report-row" key={s.source}><span>{s.source || t("غير محدد", "Unspecified")}</span><strong>{n(s.leads)}</strong></div>)}
        {!r.sources.length && <p>{t("لا توجد مصادر لهذه الفترة.", "No sources for this period.")}</p>}
      </section>
      <section aria-label={t("الحملات", "Campaigns")}>
        <h4>{t("الحملات", "Campaigns")}</h4>
        {!r.spend_coverage && <p>{t("بيانات الإنفاق غير متاحة للفترة المحددة.", "Advertising spend is unavailable for this period.")}</p>}
        {!r.campaigns.length && <p>{t("لا توجد حملات مرتبطة بهذه الفترة.", "No campaigns for this period.")}</p>}
        {r.campaigns.map(c => <article className="crm-card" key={c.campaign_id}>
          <h5 dir="ltr">{c.campaign_id}</h5>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[[t("العملاء المحتملون", "Leads"), n(c.leads)], [t("المؤهلون", "Qualified"), n(c.qualified)], [t("الرابحون", "Won"), n(c.won)],
              [t("الإنفاق", "Spend"), n(c.spend, c.currency ? ` ${c.currency}` : "")],
              [t("تكلفة العميل المحتمل", "Cost per lead"), n(c.cost_per_lead)],
              [t("تكلفة العميل المؤهل", "Cost per qualified lead"), n(c.cost_per_qualified_lead)],
              [t("تكلفة الاكتساب", "Acquisition cost"), n(c.acquisition_cost)], ["ROAS", n(c.roas, "×")]].map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </article>)}
      </section>
    </>}
  </section>;
}
