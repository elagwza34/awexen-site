import { useId, useRef, useState, type PointerEvent } from "react";
import { Blocks, Code2, Globe2, LayoutGrid, Monitor, Smartphone, Store, Workflow } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import "./HeroEcosystem.css";

type Localized = [en: string, ar: string];
type PreviewKind = "web" | "commerce" | "mobile" | "erp" | "software" | "business";
type InterfacePreview = {
  id: PreviewKind;
  icon: typeof Globe2;
  title: Localized;
  workspace: Localized;
  metrics: [Localized, string][];
  activity: Localized;
  records: [Localized, Localized][];
};

const previews: InterfacePreview[] = [
  {
    id: "web", icon: Globe2, title: ["Website Design & Development", "تصميم وتطوير المواقع"],
    workspace: ["Website overview", "نظرة عامة على الموقع"],
    metrics: [[["Sessions", "الزيارات"], "12.8k"], [["Conversion", "التحويل"], "4.6%"]],
    activity: ["Traffic overview", "حركة الزيارات"],
    records: [[["Home page", "الصفحة الرئيسية"], ["Published", "منشورة"]], [["Services", "الخدمات"], ["Published", "منشورة"]]],
  },
  {
    id: "commerce", icon: Store, title: ["E-Commerce Solutions", "حلول التجارة الإلكترونية"],
    workspace: ["Store overview", "نظرة عامة على المتجر"],
    metrics: [[["Orders", "الطلبات"], "248"], [["Products", "المنتجات"], "86"]],
    activity: ["Order activity", "نشاط الطلبات"],
    records: [[["Order #1042", "طلب #1042"], ["Paid", "مدفوع"]], [["Order #1041", "طلب #1041"], ["Shipped", "تم الشحن"]]],
  },
  {
    id: "mobile", icon: Smartphone, title: ["Mobile Applications", "تطبيقات الهواتف"],
    workspace: ["App performance", "أداء التطبيق"],
    metrics: [[["Active users", "المستخدمون النشطون"], "8.4k"], [["Retention", "الاحتفاظ"], "76%"]],
    activity: ["App engagement", "التفاعل مع التطبيق"],
    records: [[["iOS release", "إصدار iOS"], ["Live", "متاح"]], [["Android release", "إصدار Android"], ["Live", "متاح"]]],
  },
  {
    id: "erp", icon: LayoutGrid, title: ["ERP & POS Systems", "أنظمة ERP ونقاط البيع"],
    workspace: ["Operations overview", "نظرة عامة على العمليات"],
    metrics: [[["Stock items", "أصناف المخزون"], "1,280"], [["Sales today", "مبيعات اليوم"], "64"]],
    activity: ["Sales activity", "نشاط المبيعات"],
    records: [[["Warehouse stock", "مخزون المستودع"], ["Synced", "متزامن"]], [["Register 02", "نقطة البيع 02"], ["Open", "مفتوحة"]]],
  },
  {
    id: "software", icon: Code2, title: ["Custom Software Development", "تطوير برمجيات مخصصة"],
    workspace: ["System overview", "نظرة عامة على النظام"],
    metrics: [[["API requests", "طلبات API"], "24.6k"], [["Availability", "التوافر"], "99.9%"]],
    activity: ["Request activity", "نشاط الطلبات"],
    records: [[["Identity service", "خدمة الهوية"], ["Healthy", "تعمل"]], [["Workflow engine", "محرك سير العمل"], ["Healthy", "يعمل"]]],
  },
  {
    id: "business", icon: Workflow, title: ["Business Management Systems", "أنظمة إدارة الأعمال"],
    workspace: ["Business overview", "نظرة عامة على الأعمال"],
    metrics: [[["Open tasks", "المهام المفتوحة"], "32"], [["Active deals", "الصفقات النشطة"], "18"]],
    activity: ["Workflow activity", "نشاط سير العمل"],
    records: [[["Client onboarding", "تهيئة عميل"], ["In progress", "قيد التنفيذ"]], [["Invoice review", "مراجعة فاتورة"], ["Approved", "معتمدة"]]],
  },
];

const graphHeights: Record<PreviewKind, number[]> = {
  web: [28, 43, 35, 57, 46, 65, 53, 78, 68, 84, 76, 96],
  commerce: [32, 54, 48, 68, 52, 43, 76, 70, 89, 67, 83, 95],
  mobile: [22, 31, 37, 32, 46, 55, 51, 65, 59, 72, 85, 91],
  erp: [68, 40, 58, 54, 75, 46, 63, 72, 53, 82, 67, 84],
  software: [32, 38, 48, 41, 76, 60, 57, 62, 53, 83, 69, 70],
  business: [29, 43, 49, 62, 56, 66, 73, 59, 66, 88, 76, 95],
};

function MiniInterface({ kind }: { kind: PreviewKind }) {
  return (
    <span className={`ecosystem-mini ecosystem-mini--${kind}`} aria-hidden="true">
      {[0, 1, 2].map((item) => <span key={item}><i /><i /><i /></span>)}
    </span>
  );
}

export default function HeroEcosystem() {
  const { lang } = useLanguage();
  const [active, setActive] = useState<PreviewKind>("web");
  const stage = useRef<HTMLDivElement>(null);
  const pointerBounds = useRef<DOMRect | null>(null);
  const panelId = useId();
  const preview = previews.find((item) => item.id === active) ?? previews[0];
  const local = (value: Localized) => value[lang === "ar" ? 1 : 0];

  function move(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType !== "mouse" ||
      !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches
    ) return;
    const bounds = pointerBounds.current ?? event.currentTarget.getBoundingClientRect();
    pointerBounds.current = bounds;
    stage.current?.style.setProperty("--ecosystem-x", `${((event.clientX - bounds.left) / bounds.width - 0.5) * 9}px`);
    stage.current?.style.setProperty("--ecosystem-y", `${((event.clientY - bounds.top) / bounds.height - 0.5) * 7}px`);
  }

  function resetPointer() {
    pointerBounds.current = null;
    stage.current?.style.removeProperty("--ecosystem-x");
    stage.current?.style.removeProperty("--ecosystem-y");
  }

  return (
    <div className="hero-ecosystem" role="group" aria-label={local(["Digital ecosystem", "المنظومة الرقمية"])}
      onPointerMove={move} onPointerLeave={resetPointer}>
      <div className="ecosystem-stage" ref={stage}>
        <div className="ecosystem-device" id={panelId}>
          <div className="ecosystem-screen">
            <div className="ecosystem-toolbar">
              <span><Blocks size={15} aria-hidden="true" /> AWEXEN</span>
              <span className="ecosystem-preview-label">{local(["Interface preview", "معاينة الواجهة"])}</span>
              <span className="ecosystem-window-controls" aria-hidden="true"><i /><i /><i /></span>
            </div>
            <div className="ecosystem-window">
              <div className="ecosystem-rail" aria-hidden="true">
                <Monitor size={16} /><LayoutGrid size={16} /><Workflow size={16} /><Code2 size={16} />
              </div>
              <div className="ecosystem-workspace">
                <div className="ecosystem-workspace-heading">
                  <p aria-live="polite">{local(preview.workspace)}</p>
                  <preview.icon size={19} aria-hidden="true" />
                </div>
                <div className="ecosystem-metrics">
                  {preview.metrics.map(([label, value]) => (
                    <div key={label[0]}><span>{local(label)}</span><strong dir="ltr">{value}</strong></div>
                  ))}
                </div>
                <div className="ecosystem-activity">
                  <span>{local(preview.activity)}</span>
                  <div className="ecosystem-chart" aria-hidden="true">
                    {graphHeights[active].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}
                  </div>
                </div>
                <div className="ecosystem-records">
                  {preview.records.map(([label, status]) => (
                    <div key={label[0]}><span>{local(label)}</span><span>{local(status)}</span></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="ecosystem-device-base" aria-hidden="true" />
        </div>
        {previews.map((item) => (
          <div key={item.id} className={`ecosystem-node ecosystem-node--${item.id}`}>
            <button type="button" className="ecosystem-card" aria-pressed={active === item.id}
              aria-controls={panelId} onClick={() => setActive(item.id)}>
              <span className="ecosystem-card-title">
                <span className="ecosystem-card-icon"><item.icon size={16} aria-hidden="true" /></span>
                <span>{local(item.title)}</span>
              </span>
              <MiniInterface kind={item.id} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
