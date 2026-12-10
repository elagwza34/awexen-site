import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  BookOpenText,
  Bot,
  BriefcaseBusiness,
  Calculator,
  CircleDollarSign,
  Headset,
  House,
  Images,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageCircleQuestion,
  Send,
  Search,
  Settings,
  Sparkles,
  UserCog,
  UserRoundCheck,
  UsersRound,
  RefreshCw,
  Menu,
  X,
} from "lucide-react";
import QuoteInbox from "../admin/QuoteInbox";
import OffersPanel from "../admin/OffersPanel";
import AnalyticsPanel from "../admin/AnalyticsPanel";
import ProductionMonitoring from "../admin/ProductionMonitoring";
import CalculatorAdmin from "../admin/calculator/CalculatorAdmin";
import ResourceManager from "../admin/ResourceManager";
import KnowledgeManager from "../admin/KnowledgeManager";
import AiChatPanel from "../admin/AiChatPanel";
import SupportInbox from "../admin/SupportInbox";
import InboxManager from "../admin/InboxManager";
import { initiativeFields } from "../admin/initiativeFields";
import CrmWorkspace from "../admin/crm/CrmWorkspace";
import OverviewPanel from "../admin/OverviewPanel";
import { PricingSettingsPanel, SiteSettingsPanel } from "../admin/SettingsPanels";
import PermissionManager from "../admin/PermissionManager";
import EmployeeCreateForm from "../admin/EmployeeCreateForm";
import { canViewGranularSection, resolveAdminSection } from "../admin/sectionAccess";
import { resources } from "../admin/resourceDefinitions";
import type { AdminRole, SectionKey } from "../admin/types";
import { supabase } from "../lib/supabase";
import { fetchSupportUnreadCount } from "../lib/supportAdmin";
import { loadDashboardAccess } from "../lib/roleRouting";
import { clearAdminSessionDrafts, lockAdminSession } from "../lib/adminSession";
import { DashboardThemeToggle, useDashboardTheme } from "../context/DashboardThemeContext";

const allRoles: AdminRole[] = ["owner", "admin", "editor", "hr", "support"];

const navItems: Array<{
  key: SectionKey;
  label: string;
  icon: typeof House;
  roles: AdminRole[];
  group: "عام" | "المحتوى" | "المبيعات" | "التوظيف" | "التدريب" | "المعرفة" | "النظام";
}> = [
  { key: "monitoring", label: "مراقبة الإنتاج · Monitoring", icon: LayoutDashboard, roles: ["owner", "admin"], group: "النظام" },
  { key: "analytics", label: "التحليلات والتتبع · Analytics & Tracking", icon: LayoutDashboard, roles: ["owner", "admin"], group: "عام" },
  { key: "overview", label: "الرئيسية", icon: House, roles: allRoles, group: "عام" },
  { key: "messages", label: "رسائل التواصل", icon: Mail, roles: ["owner", "admin", "support"], group: "المبيعات" },
  { key: "support", label: "محادثات الدعم", icon: Headset, roles: ["owner", "admin", "support"], group: "المبيعات" },
  { key: "quotes", label: "طلبات عرض السعر", icon: FileText, roles: ["owner", "admin", "support"], group: "المبيعات" },
  { key: "calculator", label: "حاسبة تكلفة المشاريع", icon: Calculator, roles: ["owner", "admin"], group: "المبيعات" },
  { key: "offers", label: "عروض العملاء · Offers", icon: FileCheck2, roles: ["owner", "admin"], group: "المبيعات" },
  { key: "initiative", label: "طلبات المبادرة", icon: Sparkles, roles: ["owner", "admin", "support"], group: "المبيعات" },
  { key: "newsletter", label: "القائمة البريدية", icon: Send, roles: ["owner", "admin", "editor", "support"], group: "المبيعات" },
  { key: "clients", label: "إدارة العملاء", icon: UsersRound, roles: ["owner", "admin", "support"], group: "المبيعات" },
  { key: "portfolio", label: "معرض الأعمال", icon: Images, roles: ["owner", "admin", "editor"], group: "المحتوى" },
  { key: "blog", label: "المدونة", icon: BookOpenText, roles: ["owner", "admin", "editor"], group: "المحتوى" },
  { key: "trusted_logos", label: "لوجوهات العملاء الموثوقة", icon: Images, roles: ["owner", "admin", "editor"], group: "المحتوى" },
  { key: "jobs", label: "الوظائف", icon: BriefcaseBusiness, roles: ["owner", "admin", "hr"], group: "التوظيف" },
  { key: "applications", label: "طلبات التوظيف", icon: UserRoundCheck, roles: ["owner", "admin", "hr"], group: "التوظيف" },
  { key: "ai", label: "المساعد الذكي", icon: Bot, roles: ["owner", "admin"], group: "المعرفة" },
  { key: "knowledge", label: "معرفة AI", icon: Sparkles, roles: ["owner", "admin", "editor"], group: "المعرفة" },
  { key: "inquiries", label: "أسئلة الزوار", icon: MessageCircleQuestion, roles: ["owner", "admin", "editor", "support"], group: "المعرفة" },
  { key: "pricing", label: "التسعير والتقسيط", icon: CircleDollarSign, roles: ["owner", "admin"], group: "النظام" },
  { key: "users", label: "المستخدمين", icon: UserCog, roles: ["owner", "admin"], group: "النظام" },
  { key: "settings", label: "إعدادات الموقع", icon: Settings, roles: ["owner", "admin"], group: "النظام" },
];

const groups = ["عام", "المبيعات", "المحتوى", "التوظيف", "التدريب", "المعرفة", "النظام"] as const;

const applicationStatuses = [
  { label: "جديد", value: "new" }, { label: "قيد المراجعة", value: "reviewing" },
  { label: "قائمة مختصرة", value: "shortlisted" }, { label: "مقابلة", value: "interview" },
  { label: "مقبول", value: "accepted" }, { label: "مرفوض", value: "rejected" },
];

const initiativeStatuses = applicationStatuses.filter(({ value }) =>
  ["new", "reviewing", "accepted", "rejected"].includes(value)
);

const newsletterStatuses = [
  { label: "نشط", value: "true" },
  { label: "موقوف", value: "false" },
];

const inquiryStatuses = [
  { label: "جديد", value: "new" }, { label: "تمت الإجابة", value: "answered" },
  { label: "يحتاج مراجعة", value: "needs_review" }, { label: "مغلق", value: "closed" },
];

export default function AdminDashboard({ userId }: { userId: string }) {
  const { theme } = useDashboardTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const [role, setRole] = useState<AdminRole>("viewer");
  const [permissions, setPermissions] = useState<ReadonlySet<string>>(new Set());
  const [email, setEmail] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sidebar = sidebarRef.current;
    const focusable = () => Array.from(sidebar?.querySelectorAll<HTMLElement>('button, input, a[href]') ?? []).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
      if (event.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (desktop.matches) setMenuOpen(false); };
    desktop.addEventListener("change", onResize);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onResize);
      menuButtonRef.current?.focus();
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!supabase) {
      setSessionReady(true);
      return;
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        const result = await supabase?.rpc("awexen_dashboard_permissions");
        const granted = new Set<string>(!result?.error && Array.isArray(result?.data) ? result.data : []);
        setPermissions(granted);
        const access = await loadDashboardAccess(data.session);
        if (access.adminRole) setRole(access.adminRole);
      }
      setEmail(data.session?.user.email ?? "");
    }).catch(() => {}).finally(() => setSessionReady(true));
  }, []);

  const supportUnreadQuery = useQuery({
    queryKey: ["admin-support-unread"],
    queryFn: fetchSupportUnreadCount,
    enabled: sessionReady && Boolean(supabase) && canViewGranularSection("support", permissions) === true,
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const notificationCounts: Partial<Record<SectionKey, number>> = {
    support: supportUnreadQuery.data ?? 0,
  };

  const canViewEmployees = role === "owner" ||
    (role === "admin" && permissions.has("users.view") && permissions.has("users.view_sensitive"));
  const canCreateEmployees = role === "admin" && permissions.has("users.create");

  const visibleItems = useMemo(() => navItems.filter((item) =>
    item.key === "users" ? canViewEmployees || canCreateEmployees :
      canViewGranularSection(item.key, permissions) ?? item.roles.includes(role)
  ), [role, permissions, canViewEmployees, canCreateEmployees]);
  const filteredItems = useMemo(() => {
    const query = navSearch.trim().toLocaleLowerCase("ar");
    return query ? visibleItems.filter((item) => `${item.label} ${item.group}`.toLocaleLowerCase("ar").includes(query)) : visibleItems;
  }, [navSearch, visibleItems]);
  const visibleKeys = useMemo(() => new Set(visibleItems.map((item) => item.key)), [visibleItems]);
  const active = resolveAdminSection(searchParams.get("section"), visibleKeys);
  // حذف سجلات الموقع العامة متاح للمالك والمدير فقط؛ باقي الأدوار تقرأ وتحدّث فقط.
  const safeGoTo = (section: SectionKey) => {
    setMenuOpen(false);
    setNavSearch("");
    const nextSection = visibleKeys.has(section) ? section : "overview";
    const nextParams = new URLSearchParams(searchParams);
    if (nextSection === "overview") nextParams.delete("section");
    else nextParams.set("section", nextSection);
    setSearchParams(nextParams);
  };
  const activeLabel = navItems.find((item) => item.key === active)?.label ?? "لوحة التحكم";

  const logout = async () => {
    lockAdminSession();
    clearAdminSessionDrafts();
    try {
      await supabase?.auth.signOut({ scope: "local" });
    } finally {
      window.location.replace("/awexen");
    }
  };

  const clearCache = async () => {
    if (clearingCache) return;
    setClearingCache(true);
    try {
      // مسح Cache Storage والنسخة القديمة من service worker ثم إعادة التحميل
      // بـ index.html جديد (رأسه no-cache) عشان أي نشر حديث يظهر فورًا.
      if ("caches" in window) {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
      const registration = await navigator.serviceWorker?.getRegistration?.();
      await registration?.update?.();
    } catch {
      /* المسح أفضل جهد؛ إعادة التحميل بتتم على أي حال. */
    }
    window.location.replace(`${window.location.pathname}?v=${Date.now()}`);
  };

  return (
    <section dir="rtl" className={`admin-shell dashboard-${theme} min-h-screen bg-[#080b12] text-white`}>
      <header inert={menuOpen} className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#080b12]/95 backdrop-blur-xl">
        <div className="flex min-h-16 w-full items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button ref={menuButtonRef} type="button" onClick={() => setMenuOpen(true)} aria-label="فتح قائمة لوحة التحكم" aria-expanded={menuOpen} aria-controls="admin-navigation" className="admin-icon-button lg:!hidden"><Menu className="h-5 w-5" /></button>
            <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-500/15 text-brand-300 lg:grid"><LayoutDashboard className="h-4 w-4" /></span>
            <div className="min-w-0"><p className="truncate text-[11.5px] font-extrabold">Awexen Admin</p><p className="truncate text-[9px] text-white/35">{activeLabel}</p></div>
          </div>
          <div className="flex items-center gap-2">
            <DashboardThemeToggle />
            <a href="/" target="_blank" rel="noreferrer" className="admin-button-secondary !hidden sm:!inline-flex">عرض الموقع</a>
            <span className="hidden max-w-44 truncate text-[9.5px] text-white/35 lg:block" dir="ltr">{email}</span>
            <span className="hidden rounded-full border border-brand-500/20 bg-brand-500/[0.06] px-2.5 py-1 text-[9px] font-bold text-brand-200 sm:block">{role}</span>
            <button
              type="button"
              onClick={() => void clearCache()}
              disabled={clearingCache}
              className="admin-button-secondary shrink-0 disabled:opacity-60"
              aria-label="مسح الكاش وإعادة تحميل الصفحة"
              title="مسح الكاش وإعادة تحميل الصفحة"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${clearingCache ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">{clearingCache ? "جاري المسح…" : "مسح الكاش"}</span>
            </button>
            <button type="button" onClick={() => void logout()} className="admin-icon-button !hidden text-red-300 sm:!inline-flex" aria-label="تسجيل الخروج"><LogOut className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      </header>

      <div className="grid w-full gap-4 px-3 py-4 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-5">
        {menuOpen && <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <aside ref={sidebarRef} id="admin-navigation" role={menuOpen ? "dialog" : undefined} aria-modal={menuOpen || undefined} aria-label="قائمة لوحة التحكم" className={`admin-sidebar ${menuOpen ? "is-open" : ""} h-fit rounded-xl border border-white/[0.07] bg-white/[0.018] p-2 lg:sticky lg:top-[80px]`}>
          <div className="mb-4 flex items-center justify-between gap-2 lg:hidden">
            <div className="min-w-0"><h2 className="text-base font-bold">لوحة التحكم</h2><p dir="ltr" className="mt-1 truncate text-xs text-white/55">{email}</p></div>
            <button type="button" className="admin-icon-button shrink-0" onClick={() => setMenuOpen(false)} aria-label="إغلاق القائمة"><X className="h-5 w-5" /></button>
          </div>
          <label className="relative mb-3 block">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
            <input value={navSearch} onChange={(event) => setNavSearch(event.target.value)} placeholder="ابحث في الأقسام" aria-label="البحث في أقسام لوحة التحكم" className="admin-input pr-9" />
          </label>
          <nav className="space-y-4" aria-label="أقسام لوحة التحكم">
            {groups.map((group) => {
              const items = filteredItems.filter((item) => item.group === group);
              if (!items.length) return null;
              return (
                <div key={group} className="space-y-1">
                  <p className="px-2 pb-1 text-[11px] font-bold text-white/45">{group}</p>
                  <div className="space-y-0.5">
                    {items.map(({ key, label, icon: Icon }) => {
                      const notificationCount = notificationCounts[key] ?? 0;
                      const isActive = active === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => safeGoTo(key)}
                          aria-current={isActive ? "page" : undefined}
                          title={label}
                          className={`group relative flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-bold transition-all duration-200 lg:min-h-9 lg:text-[10.5px] ${
                            isActive
                              ? "bg-brand-500 text-white shadow-lg shadow-brand-500/25"
                              : "text-white/55 hover:bg-white/[0.07] hover:text-white hover:shadow-sm"
                          }`}
                          aria-label={notificationCount > 0 ? `${label}: ${notificationCount} إشعار جديد` : label}
                        >
                          {/* علامة الصفحة الحالية: شريط جانبي + توهّج */}
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-y-1.5 -right-px w-[3px] rounded-full bg-brand-400 transition-all duration-200 ${
                              isActive ? "opacity-100 shadow-[0_0_10px_2px] shadow-brand-400/60" : "opacity-0 group-hover:opacity-40"
                            }`}
                          />
                          <Icon className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isActive ? "" : "group-hover:scale-110"}`} />
                          <span className="truncate">{label}</span>
                          {notificationCount > 0 && (
                            <span className={`mr-auto grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-[8px] font-black leading-none ${isActive ? "bg-white text-brand-600" : "bg-brand-500 text-white shadow-md shadow-brand-500/20"}`}>
                              {notificationCount > 99 ? "99+" : notificationCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
          {filteredItems.length === 0 && <p className="p-4 text-sm text-white/55">لا توجد أقسام مطابقة لبحثك.</p>}
          <div className="mt-5 grid gap-2 border-t border-white/10 pt-4 lg:hidden">
            <a href="/" target="_blank" rel="noreferrer" className="admin-button-secondary">عرض الموقع</a>
            <button type="button" onClick={() => void clearCache()} disabled={clearingCache} className="admin-button-secondary"><RefreshCw className={`h-4 w-4 ${clearingCache ? "animate-spin" : ""}`} />{clearingCache ? "جاري مسح الكاش…" : "مسح الكاش"}</button>
            <button type="button" onClick={() => void logout()} className="admin-button-secondary text-red-300"><LogOut className="h-4 w-4" />تسجيل الخروج</button>
          </div>
        </aside>

        <main inert={menuOpen} className="min-w-0 rounded-xl border border-white/[0.07] bg-[#0d111b] p-4 sm:p-5">
          {active === "analytics" && canViewGranularSection("analytics", permissions) && <AnalyticsPanel />}
          {active === "monitoring" && <ProductionMonitoring />}
          {active === "overview" && permissions.has("overview.view") && <OverviewPanel role={role} goTo={safeGoTo} />}
          {(active === "portfolio" || active === "blog" || active === "jobs" || active === "trusted_logos") && <ResourceManager key={active} definition={resources[active]} draftOwnerId={userId}
            access={{ create: permissions.has(`${active}.create`), edit: permissions.has(`${active}.edit`), delete: permissions.has(`${active}.delete`), publish: permissions.has(`${active}.publish`), manage: permissions.has(`${active}.manage`) }} />}
          {active === "clients" && <CrmWorkspace permissions={permissions} userId={userId} isOwner={role === "owner"} />}
          {active === "offers" && <OffersPanel access={{ create: permissions.has("offers.create"), edit: permissions.has("offers.edit"), delete: permissions.has("offers.delete"), publish: permissions.has("offers.publish") }} />}
          {active === "knowledge" && <KnowledgeManager userId={userId} permissions={permissions} />}
          {active === "ai" && <AiChatPanel canEdit={permissions.has("ai.edit")} canTest={permissions.has("ai.manage")} />}
          {active === "support" && <SupportInbox canReply={permissions.has("support.create")} canEdit={permissions.has("support.edit")} canManage={permissions.has("support.manage")} />}

          {active === "messages" && (
            <InboxManager table="contact_messages" title="رسائل التواصل" description="طلبات الخدمات وعروض الأسعار الواردة من صفحة التواصل." titleKey="name" previewKeys={["service", "budget"]} canDelete={permissions.has("messages.delete")} fields={[
              { key: "email", label: "البريد", kind: "email" }, { key: "phone", label: "الهاتف", kind: "phone" },
              { key: "service", label: "الخدمة" }, { key: "budget", label: "الميزانية" }, { key: "message", label: "الرسالة", wide: true },
            ]} />
          )}
          {active === "quotes" && <QuoteInbox canDelete={permissions.has("quotes.delete")} canEdit={permissions.has("quotes.edit")} canExport={permissions.has("quotes.export")} />}
          {active === "calculator" && <CalculatorAdmin permissions={permissions} />}
          {active === "initiative" && (
            <InboxManager
              table="initiative_applications"
              statusOptions={initiativeStatuses}
              title="طلبات المبادرة"
              description="طلبات مبادرة تصميم موقع إلكتروني مجانًا لبيزنس واحد."
              titleKey="applicant_name"
              titleFallbackKey="name"
              dateKey="submitted_at"
              previewKeys={["business_name", "business_sector", "email"]}
              canDelete={permissions.has("initiative.delete")}
              canEdit={permissions.has("initiative.edit")}
              fields={initiativeFields}
            />
          )}
          {active === "newsletter" && (
            <InboxManager table="newsletter_subscribers" statusOptions={newsletterStatuses} statusField="is_active" canEdit={permissions.has("newsletter.edit")} title="القائمة البريدية" description="عناوين البريد المسجلة من نموذج النشرة الأسبوعية في الموقع." titleKey="email" previewKeys={["source"]} canDelete={permissions.has("newsletter.delete")} fields={[
              { key: "email", label: "البريد", kind: "email" }, { key: "source", label: "مصدر الاشتراك" },
            ]} />
          )}
          {active === "applications" && (
            <InboxManager table="job_applications" title="طلبات التوظيف" description="راجع الخبرات والمهارات والروابط، ثم حدّث حالة كل متقدم." statusOptions={applicationStatuses} titleKey="name" titleFallbackKey="full_name" previewKeys={["location", "years_experience"]} canDelete={permissions.has("applications.delete")} canEdit={permissions.has("applications.edit")} fields={[
              { key: "email", label: "البريد", kind: "email" }, { key: "phone", label: "الهاتف", kind: "phone" },
              { key: "location", label: "المكان" }, { key: "years_experience", label: "سنوات الخبرة" }, { key: "skills", label: "المهارات", wide: true },
              { key: "portfolio_url", label: "Portfolio", kind: "url" }, { key: "linkedin_url", label: "LinkedIn", kind: "url" }, { key: "cv_url", label: "السيرة الذاتية", kind: "url" },
              { key: "cover_note", label: "نبذة المتقدم", wide: true }, { key: "admin_notes", label: "ملاحظات الإدارة", wide: true },
            ]} />
          )}
          {active === "inquiries" && (
            <InboxManager table="ai_inquiries" title="أسئلة قاعدة المعرفة" description="راقب الأسئلة التي وجدت إجابة، ووسّع المعرفة للأسئلة التي تحتاج مراجعة." statusOptions={inquiryStatuses} titleKey="question" previewKeys={["email"]} canDelete={permissions.has("inquiries.delete")} canEdit={permissions.has("inquiries.edit")} fields={[
              { key: "email", label: "البريد", kind: "email" }, { key: "question", label: "السؤال", wide: true }, { key: "answer", label: "الإجابة المستخدمة", wide: true },
            ]} />
          )}

          {active === "pricing" && <PricingSettingsPanel canEdit={permissions.has("pricing.edit")} />}
          {active === "users" && (canViewEmployees || canCreateEmployees) && (
            <section className="space-y-5">
              <h2 className="text-lg font-bold">المستخدمين</h2>
              {canViewEmployees
                ? <PermissionManager permissions={permissions} owner={role === "owner"} />
                : <EmployeeCreateForm />}
            </section>
          )}
          {active === "settings" && <SiteSettingsPanel canEdit={permissions.has("settings.edit")}
            canViewSensitive={permissions.has("settings.view_sensitive")} canManage={permissions.has("settings.manage")} />}
        </main>
      </div>
    </section>
  );
}
