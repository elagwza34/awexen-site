import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FileDown,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useConfirmDialog } from "../components/ConfirmDialog";
import { deleteAdminRecords } from "../lib/adminDeletion";
import { supabase } from "../lib/supabase";

/** صف طلب عرض سعر كما comes من public.quote_requests */
type QuoteRow = {
  id?: number;
  name?: string;
  email?: string;
  phone?: string;
  project_type?: string;
  industry?: string;
  current_site?: string;
  goals?: string;
  pages?: string;
  languages?: string;
  design_style?: string;
  colors?: string;
  logo?: string;
  content_ready?: string;
  products?: string;
  payments?: string;
  features?: string;
  hosting?: string;
  domain?: string;
  seo?: string;
  analytics?: string;
  maintenance?: string;
  timeline?: string;
  budget?: string;
  reference?: string;
  notes?: string;
  status?: string;
  admin_notes?: string | null;
  quoted_amount?: number | null;
  quote_sent_at?: string | null;
  created_at?: string;
  deleted_at?: string | null;
};

const STATUSES = [
  { value: "new", label: "جديد", tone: "bg-blue-500/12 text-blue-300 border-blue-400/25" },
  { value: "reviewed", label: "قيد المراجعة", tone: "bg-amber-500/12 text-amber-300 border-amber-400/25" },
  { value: "quoted", label: "تم إرسال عرض", tone: "bg-brand-500/12 text-brand-300 border-brand-400/25" },
  { value: "accepted", label: "مقبول", tone: "bg-emerald-500/12 text-emerald-300 border-emerald-400/25" },
  { value: "rejected", label: "مرفوض", tone: "bg-red-500/12 text-red-300 border-red-400/25" },
];

const statusTone = (value?: string) => STATUSES.find((s) => s.value === value)?.tone ?? STATUSES[0].tone;
const statusLabel = (value?: string) => STATUSES.find((s) => s.value === value)?.label ?? "جديد";

/** الأعمدة بترتيب العرض، مقسومة لمجموعات بتتحكم في العرض والـ PDF */
const GROUPS: { title: string; fields: { key: keyof QuoteRow; label: string; wide?: boolean }[] }[] = [
  {
    title: "بيانات العميل",
    fields: [
      { key: "name", label: "الاسم" },
      { key: "email", label: "البريد الإلكتروني" },
      { key: "phone", label: "الهاتف" },
      { key: "industry", label: "القطاع" },
    ],
  },
  {
    title: "نطاق المشروع",
    fields: [
      { key: "project_type", label: "نوع المشروع" },
      { key: "goals", label: "الأهداف", wide: true },
      { key: "current_site", label: "الموقع الحالي", wide: true },
      { key: "pages", label: "عدد الصفحات" },
      { key: "languages", label: "اللغات" },
      { key: "timeline", label: "الموعد المطلوب" },
    ],
  },
  {
    title: "الشكل والمحتوى",
    fields: [
      { key: "design_style", label: "ستايل التصميم" },
      { key: "colors", label: "الألوان" },
      { key: "logo", label: "الشعار" },
      { key: "content_ready", label: "المحتوى" },
    ],
  },
  {
    title: "المزايا والوظائف",
    fields: [
      { key: "products", label: "عدد المنتجات" },
      { key: "payments", label: "وسائل الدفع" },
      { key: "features", label: "المزايا المطلوبة", wide: true },
    ],
  },
  {
    title: "الجوانب التقنية",
    fields: [
      { key: "hosting", label: "الاستضافة" },
      { key: "domain", label: "النطاق" },
      { key: "seo", label: "SEO" },
      { key: "analytics", label: "التحليلات" },
      { key: "maintenance", label: "الصيانة", wide: true },
    ],
  },
  {
    title: "الميزانية",
    fields: [
      { key: "budget", label: "الميزانية التقديرية" },
      { key: "reference", label: "روابط مرجعية", wide: true },
      { key: "notes", label: "ملاحظات العميل", wide: true },
    ],
  },
];

const cell = (row: QuoteRow, key: keyof QuoteRow) => {
  const raw = row[key];
  return raw === null || raw === undefined || String(raw).trim() === "" ? "—" : String(raw);
};

/** تفاصيل الطلب داخل المودال — نفس المحتوى اللي بيتبع في الـ PDF */
function QuoteDetails({ row }: { row: QuoteRow }) {
  return (
    <div className="space-y-5">
      {GROUPS.map((group) => {
        const filled = group.fields.filter((f) => cell(row, f.key) !== "—");
        if (!filled.length) return null;
        return (
          <section key={group.title}>
            <h3 className="mb-2.5 text-[11px] font-black text-brand-300">{group.title}</h3>
            <dl className="grid gap-3 sm:grid-cols-2">
              {filled.map((f) => (
                <div key={String(f.key)} className={f.wide ? "sm:col-span-2" : ""}>
                  <dt className="text-[9.5px] font-bold text-white/35">{f.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap break-words text-[12px] leading-6 text-white/80">
                    {cell(row, f.key)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
export default function QuoteInbox({ canDelete, canEdit, canExport }: {
  canDelete: boolean;
  canEdit: boolean;
  canExport: boolean;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [rows, setRows] = useState<QuoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!supabase) {
      setError("اتصال Supabase غير مهيأ.");
      setLoading(false);
      return;
    }
    const { data, error: loadError } = await supabase
      .from("quote_requests")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (loadError) {
      setRows([]);
      setError(`تعذر تحميل الطلبات. تأكد من تشغيل ملف SQL وسياسة الدور الحالي. (${loadError.message})`);
    } else {
      setRows((data ?? []) as QuoteRow[]);
      setSelected(new Set());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Escape يقفل بوب أب التفاصيل.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const open = rows.find((row) => row.id === openId) ?? null;

  const patch = (id: number, values: Partial<QuoteRow>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...values } : row)));

  const changeStatus = async (row: QuoteRow, status: string) => {
    if (!supabase || row.id === undefined || !canEdit) return;
    setBusyId(row.id);
    const { data, error: updateError } = await supabase
      .from("quote_requests")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", row.id).select("id").maybeSingle();
    setBusyId(null);
    if (updateError || !data) {
      setError(updateError?.message ?? "لم يعد تعديل هذا الطلب متاحًا.");
      return;
    }
    patch(row.id, { status });
    setNotice(`تم تحديث حالة الطلب إلى «${statusLabel(status)}».`);
  };

  const saveQuote = async () => {
    if (!supabase || open?.id === undefined || !canEdit) return;
    const amount = Number(quoteAmount.replace(/[^\d.]/g, ""));
    const clean = Number.isFinite(amount) && amount > 0 ? amount : null;
    const stamp = new Date().toISOString();
    setBusyId(open.id);
    const { data, error: updateError } = await supabase
      .from("quote_requests")
      .update({
        status: "quoted",
        quoted_amount: clean,
        admin_notes: quoteNotes.trim() || null,
        quote_sent_at: stamp,
        updated_at: stamp,
      })
      .eq("id", open.id).select("id").maybeSingle();
    setBusyId(null);
    if (updateError || !data) {
      setError(updateError?.message ?? "لم يعد تعديل هذا الطلب متاحًا.");
      return;
    }
    patch(open.id, {
      status: "quoted",
      quoted_amount: clean,
      admin_notes: quoteNotes.trim() || null,
      quote_sent_at: stamp,
    });
    setNotice("تم حفظ عرض السعر. استخدم زر «رد على العميل» لإرساله.");
  };

  const printQuote = async (id: number) => {
    if (!supabase || !canExport) return;
    const { data, error: exportError } = await supabase.rpc("awexen_quote_for_print", { quote_id: id }).maybeSingle();
    if (exportError || !data) {
      setError(exportError?.message ?? "لم يعد تصدير هذا الطلب متاحًا.");
      return;
    }
    patch(id, data as QuoteRow);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()));
  };

  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ar");
    return rows.filter((row) => {
      if (statusFilter && (row.status ?? "new") !== statusFilter) return false;
      if (!query) return true;
      return [
        statusLabel(row.status), row.name, row.email, row.phone, row.project_type,
        row.budget, row.goals, row.industry, row.notes,
      ].filter(Boolean).join(" ").toLocaleLowerCase("ar").includes(query);
    });
  }, [rows, search, statusFilter]);

  const visibleIds = filteredRows.map((row) => String(row.id));
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const someSelected = visibleIds.some((id) => selected.has(id));

  const toggleSelect = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const isFinancialQuote = (row: QuoteRow) =>
    Boolean(row.quoted_amount) || ["quoted", "accepted"].includes(row.status ?? "");

  const askDelete = async (targets: QuoteRow[]) => {
    if (!canDelete || deleting || targets.length === 0) return;
    const archiveCount = targets.filter(isFinancialQuote).length;
    const deleteCount = targets.length - archiveCount;
    const description = targets.length === 1
      ? (archiveCount > 0
        ? "الطلب مرتبط بعرض سعر أو قبول، فسيتم أرشفته وإخفاؤه من القائمة مع الاحتفاظ بسجله التجاري."
        : "سيُحذف الطلب نهائيًا من قاعدة البيانات. لا يمكن التراجع.")
      : `سيتم حذف ${deleteCount} طلبًا نهائيًا${archiveCount > 0 ? `، وأرشفة ${archiveCount} طلبًا مرتبطًا بعرض سعر` : ""}. لا يمكن التراجع عن الحذف.`;
    const approved = await confirm({
      title: targets.length === 1 ? "حذف الطلب؟" : `حذف ${targets.length} طلب؟`,
      description,
      confirmLabel: "نعم، احذف",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!approved) return;

    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await deleteAdminRecords("quote_requests", targets.map((row) => String(row.id)));
      const removed = new Set([...result.deleted_ids, ...result.archived_ids]);
      if (removed.size > 0) {
        setRows((current) => current.filter((row) => !removed.has(String(row.id))));
        setSelected((current) => {
          const next = new Set(current);
          removed.forEach((id) => next.delete(id));
          return next;
        });
        if (openId !== null && removed.has(String(openId))) setOpenId(null);
      }
      const parts: string[] = [];
      if (result.deleted > 0) parts.push(`تم حذف ${result.deleted} طلبًا`);
      if (result.archived > 0) parts.push(`تمت أرشفة ${result.archived} طلبًا`);
      if (parts.length > 0) setNotice(`${parts.join("، ")}.`);
      const issueMessages = [
        ...(result.blocked.length > 0 ? [result.blocked.map((item) => item.reason).join(" — ")] : []),
        ...result.errors,
      ];
      if (issueMessages.length > 0) setError(`لم يتم حذف بعض الطلبات: ${issueMessages.join(" — ")}`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "تعذر حذف الطلبات. حاول مرة أخرى.");
    } finally {
      setDeleting(false);
    }
  };

  const newCount = useMemo(() => rows.filter((r) => !r.status || r.status === "new").length, [rows]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 border-b border-white/8 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[17px] font-extrabold text-white">طلبات عرض السعر</h2>
            <span className="rounded-full bg-white/5 px-2 py-1 text-[9.5px] text-white/45">{rows.length}</span>
            {newCount > 0 && (
              <span className="rounded-full bg-brand-500/15 px-2 py-1 text-[9.5px] font-bold text-brand-300">
                {newCount} جديد
              </span>
            )}
          </div>
          <p className="mt-1 text-[11.5px] leading-5 text-white/45">
            كل طلب في سطر مختصر. اضغط «التفاصيل» تشوف كل الحقول وتحمّله PDF أو تسجّل عرض السعر، وتقدر تحذف طلبًا واحدًا أو عدة طلبات.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="admin-button-secondary">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />تحديث
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
          <input
            value={search}
            onChange={(event) => { setSearch(event.target.value); setSelected(new Set()); }}
            placeholder="ابحث بالاسم أو البريد أو المشروع..."
            aria-label="بحث في طلبات عرض السعر"
            className="admin-input pr-9"
          />
        </label>
        <select
          value={statusFilter}
          onChange={(event) => { setStatusFilter(event.target.value); setSelected(new Set()); }}
          aria-label="تصفية بالحالة"
          className="admin-input sm:w-44"
        >
          <option value="">كل الحالات</option>
          {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
        </select>
        {canDelete && filteredRows.length > 0 && (
          <label className="admin-button-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(element) => { if (element) element.indeterminate = someSelected && !allSelected; }}
              onChange={toggleSelectAll}
              className="h-3.5 w-3.5 accent-red-500"
            />
            تحديد الكل
          </label>
        )}
      </div>

      {(search.trim() || statusFilter) && (
        <p className="text-[10.5px] text-white/40">عرض {filteredRows.length} من {rows.length} طلب.</p>
      )}

      {canDelete && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/8 p-3">
          <span className="text-[11.5px] font-bold text-red-200">تم تحديد {selected.size}</span>
          <button
            type="button"
            onClick={() => void askDelete(rows.filter((row) => selected.has(String(row.id))))}
            disabled={deleting}
            className="admin-button-danger"
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            حذف المحدد ({selected.size})
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="admin-button-secondary">إلغاء التحديد</button>
        </div>
      )}

      {error && <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/8 p-3 text-[11.5px] leading-5 text-red-200">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/8 p-3 text-[11.5px] text-emerald-200">{notice}</div>}

      {loading ? (
        <div className="grid min-h-36 place-items-center rounded-xl border border-white/8 bg-white/[0.02]">
          <Loader2 className="h-5 w-5 animate-spin text-white/40" />
        </div>
      ) : rows.length === 0 ? (
        <div className="grid min-h-36 place-items-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] text-[12px] text-white/40">
          لا توجد طلبات حتى الآن.
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="grid min-h-36 place-items-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] text-[12px] text-white/40">
          لا توجد طلبات مطابقة للبحث أو التصفية.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredRows.map((row) => {
            return (
              <article key={String(row.id)} className="rounded-xl border border-white/8 bg-white/[0.018]">
                <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {canDelete && row.id !== undefined && (
                      <input
                        type="checkbox"
                        checked={selected.has(String(row.id))}
                        onChange={() => toggleSelect(String(row.id))}
                        aria-label={`تحديد طلب ${row.name || ""}`}
                        className="h-4 w-4 shrink-0 accent-red-500"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[12.5px] font-bold text-white">{row.name || "بدون اسم"}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusTone(row.status)}`}>
                          {statusLabel(row.status)}
                        </span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-white/40">
                        {row.email && <span dir="ltr" className="flex items-center gap-1"><Mail className="h-3 w-3" />{row.email}</span>}
                        {row.phone && <span dir="ltr" className="flex items-center gap-1"><Phone className="h-3 w-3" />{row.phone}</span>}
                        {row.project_type && <span>{row.project_type}</span>}
                        {row.budget && <span>{row.budget}</span>}
                        {row.created_at && (
                          <time dateTime={row.created_at}>
                            {new Date(row.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}
                          </time>
                        )}
                      </span>
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenId(row.id!);
                        setQuoteAmount(row.quoted_amount ? String(row.quoted_amount) : "");
                        setQuoteNotes(row.admin_notes ?? "");
                      }}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/65 transition hover:border-brand-500/50 hover:text-white"
                    >
                      التفاصيل
                    </button>
                    {row.email && (
                      <a href={`mailto:${row.email}`} aria-label={`رد على ${row.name}`} className="admin-icon-button">
                        <Mail className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void askDelete([row])}
                      disabled={deleting}
                      aria-label={`حذف طلب ${row.name}`}
                      className="admin-icon-button text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* بوب أب التفاصيل: طلب واحد بس في كل مرة */}
      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`تفاصيل طلب ${open.name || ""}`}
          onClick={() => setOpenId(null)}
        >
          <div
            className="my-8 w-full max-w-3xl rounded-2xl border border-white/10 bg-[#0d111b] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="mb-4 flex items-start justify-between gap-3 border-b border-white/8 pb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[16px] font-extrabold text-white">{open.name || "بدون اسم"}</h3>
                  <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusTone(open.status)}`}>
                    {statusLabel(open.status)}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-white/40">
                  {open.project_type || "—"} · {open.budget || "ميزانية غير محددة"}
                  {open.created_at && ` · ${new Date(open.created_at).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = open;
                    setOpenId(null);
                    void askDelete([target]);
                  }}
                  disabled={deleting}
                  aria-label={`حذف طلب ${open.name}`}
                  className="admin-icon-button text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setOpenId(null)} aria-label="إغلاق التفاصيل" className="admin-icon-button">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div id="quote-print">
              <QuoteDetails row={open} />
            </div>

            <div className="no-print mt-5 flex flex-wrap items-center gap-2 border-t border-white/8 pt-4">
              {canExport && open.id !== undefined && <button type="button" onClick={() => void printQuote(open.id!)} className="admin-button-secondary">
                <FileDown className="h-3.5 w-3.5" />تحميل PDF
              </button>}
              {open.email && (
                <a
                  href={`mailto:${open.email}?subject=${encodeURIComponent("عرض سعر مشروعك — Awexen")}`}
                  className="admin-button-secondary"
                >
                  <Send className="h-3.5 w-3.5" />رد على العميل
                </a>
              )}
              <span className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />
              {canEdit && STATUSES.filter((s) => s.value !== (open.status ?? "new")).map((s) => (
                <button
                  key={s.value}
                  type="button"
                  disabled={busyId === open.id}
                  onClick={() => void changeStatus(open, s.value)}
                  className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/60 transition hover:border-brand-500/50 hover:text-white"
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* تسجيل عرض السعر على الطلب */}
            <fieldset disabled={!canEdit} className="no-print mt-4 rounded-xl border border-brand-500/20 bg-brand-500/[0.04] p-4">
              <h3 className="text-[12px] font-extrabold text-white">تسجيل عرض السعر</h3>
              <p className="mt-1 text-[10.5px] text-white/45">
                بيتحفظ على الطلب بتاريخ الإرسال، وتقدر ترسله للعميل من زر «رد على العميل».
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
                <div>
                  <label htmlFor="quote-amount" className="mb-1.5 block text-[10px] font-bold text-white/50">
                    المبلغ المقترح
                  </label>
                  <input
                    id="quote-amount"
                    dir="ltr"
                    inputMode="decimal"
                    value={quoteAmount}
                    onChange={(e) => setQuoteAmount(e.target.value)}
                    placeholder="15000"
                    className="admin-input"
                  />
                </div>
                <div>
                  <label htmlFor="quote-notes" className="mb-1.5 block text-[10px] font-bold text-white/50">
                    ملاحظات العرض
                  </label>
                  <input
                    id="quote-notes"
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    placeholder="يشمل التصميم والاستضافة وثلاثة أشهر دعم"
                    className="admin-input"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busyId === open.id}
                onClick={() => void saveQuote()}
                className="admin-button-primary mt-3"
              >
                {busyId === open.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                حفظ عرض السعر
              </button>
              {open.quoted_amount ? (
                <p className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/8 p-3 text-[11px] text-emerald-200">
                  عرض مسجّل: <span dir="ltr" className="font-black">{Number(open.quoted_amount).toLocaleString("en-US")}</span>
                  {open.quote_sent_at && ` · بتاريخ ${new Date(open.quote_sent_at).toLocaleString("ar-EG", { dateStyle: "short" })}`}
                </p>
              ) : null}
            </fieldset>
          </div>
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
