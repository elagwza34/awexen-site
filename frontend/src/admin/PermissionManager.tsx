import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "../context/LanguageContext";
import EmployeeCreateForm from "./EmployeeCreateForm";
import UserManagementDialog from "./UserManagementDialog";
import { supabase } from "../lib/supabase";

type Role = { id: string; name: string; permissions: string[]; editable: boolean };
type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  custom_role: string | null;
  overrides: Record<string, boolean>;
  delegation_scope: string[];
  outsideDirectory?: boolean;
};
type Directory = {
  registry: string[];
  system: Record<string, string[]>;
  roles: Role[];
  employees: Employee[];
  history: { actor_id: string | null; target_id: string; operation: string; occurred_at: string }[];
};
type Draft =
  | { kind: "role"; scopeFor?: string; id: string | null; name: string; permissions: string[] }
  | { kind: "employee"; employee: Employee };

const systemRoles = [
  ["admin", "مدير", "Administrator"],
  ["editor", "محرر محتوى", "Content editor"],
  ["hr", "موارد بشرية", "Human resources"],
  ["support", "دعم وعملاء", "Support"],
  ["viewer", "مشاهد", "Viewer"],
] as const;

const inputClass = "w-full rounded-lg border border-white/15 bg-ink-950 px-3 py-2 text-sm";
const modules: Record<string, string> = {
  overview: "نظرة عامة", analytics: "التحليلات", monitoring: "المراقبة", messages: "الرسائل",
  support: "الدعم", quotes: "عروض الأسعار", calculator: "الحاسبة", offers: "العروض", initiative: "المبادرة",
  newsletter: "النشرة البريدية", clients: "العملاء", portfolio: "المشاريع", blog: "المدونة",
  trusted_logos: "شعارات العملاء", jobs: "الوظائف", applications: "طلبات التوظيف", ai: "الذكاء الاصطناعي",
  knowledge: "قاعدة المعرفة", inquiries: "الاستفسارات", pricing: "الأسعار", users: "الموظفون", settings: "الإعدادات",
};
const actions: Record<string, string> = {
  view_assigned: "عرض العملاء المسندين", view_all: "عرض كل العملاء", assign: "إسناد العملاء والمتابعات",
  manage_deals: "إدارة الصفقات", view_analytics: "عرض تقارير إدارة العملاء",
  manage_scoring: "إدارة قواعد تقييم العملاء المحتملين", manage_integration: "إدارة تكامل Meta",
  view: "عرض", create: "إنشاء", edit: "تعديل", delete: "حذف", approve: "موافقة", reject: "رفض",
  publish: "نشر", export: "تصدير", manage: "إدارة", view_sensitive: "عرض البيانات الحساسة",
  view_financial: "عرض البيانات المالية", assign_role: "تعيين دور", assign_permission: "تعيين صلاحية",
  suspend: "إيقاف", reset_password: "إعادة تعيين كلمة المرور", revoke_sessions: "إلغاء الجلسات", view_audit: "عرض السجل",
};
const auditOperations: Record<string, string> = {
  "employee.access": "تغيير الدور أو حالة الحساب",
  "employee.delegation_scope": "تعديل نطاق التفويض",
  "employee.recovery_requested": "طلب إعادة تعيين كلمة المرور",
  "employee.revoke": "إلغاء جلسات الإدارة",
  "employee.save": "حفظ بيانات أو صلاحيات موظف",
  "role.delete": "حذف دور",
  "role.save": "حفظ دور",
};
const format = (key: string) => key.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());

export default function PermissionManager({ permissions, owner }: { permissions: ReadonlySet<string>; owner: boolean }) {
  const { lang, pick } = useLanguage();
  const can = (action: string) => owner || permissions.has(`users.${action}`);
  const canAssignAccess = ["assign_role", "assign_permission"].some(can);
  const canEditEmployee = can("edit") || canAssignAccess;
  const [tab, setTab] = useState<"employees" | "roles">("employees");
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const [result, profiles] = await Promise.all([
      supabase.rpc("awexen_rbac_directory"),
      owner ? supabase.from("profiles").select("user_id,email,full_name,role,is_active").order("created_at", { ascending: false }) : null,
    ]);
    if (result.error) throw new Error(result.error.message);
    if (profiles?.error) throw new Error(profiles.error.message);
    const next = result.data as Directory;
    const listed = new Set(next.employees.map((employee) => employee.id));
    const otherAccounts: Employee[] = (profiles?.data ?? []).filter((profile) => !listed.has(profile.user_id)).map((profile) => ({
      id: profile.user_id,
      email: profile.email ?? "",
      name: profile.full_name ?? "",
      role: profile.role,
      active: profile.is_active,
      custom_role: null,
      overrides: {},
      delegation_scope: [],
      outsideDirectory: true,
    }));
    setDirectory({ ...next, employees: [...next.employees, ...otherAccounts] });
  }, [owner]);

  useEffect(() => {
    void load().catch((failure: Error) => setError(failure.message));
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const begin = (next: Draft | null) => {
    if (dirty && !window.confirm(pick("تجاهل التغييرات غير المحفوظة؟", "Discard unsaved changes?"))) return;
    setDraft(next);
    setDirty(false);
    setSearch("");
    setError("");
    setSuccess("");
  };
  const update = (next: Draft) => { setDraft(next); setDirty(true); };

  const perform = async (operation: (() => Promise<void>) | null, message: string) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await operation?.();
      setSuccess(message);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !supabase || busy || (draft.kind === "employee" && draft.employee.role === "owner")) return;
    const client = supabase;
    void perform(async () => {
      const result = draft.kind === "role"
        ? draft.scopeFor
          ? await client.rpc("awexen_set_delegation_scope", {
            administrator: draft.scopeFor, permission_keys: draft.permissions,
          })
          : await client.rpc("awexen_rbac_save_role", {
          target_role_id: draft.id, role_name: draft.name, permission_keys: draft.permissions,
        })
        : await client.rpc("awexen_rbac_save_employee", {
          target_employee_id: draft.employee.id, employee_name: draft.employee.name,
          custom_role_id: draft.employee.custom_role, permission_overrides: draft.employee.overrides,
        });
      if (result.error) throw new Error(result.error.message);
      setDirty(false);
      setDraft(null);
    }, pick("تم الحفظ.", "Saved."));
  };

  if (!directory) return <p role={error ? "alert" : "status"}>{error || pick("جارٍ التحميل…", "Loading…")}</p>;
  const grouped = new Map<string, string[]>();
  for (const key of directory.registry) {
    const [module, action] = key.split(".");
    if (draft?.kind === "role" && draft.scopeFor && module === "users") continue;
    if (!`${key} ${modules[module] ?? ""} ${actions[action] ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())) continue;
    grouped.set(module, [...(grouped.get(module) ?? []), key]);
  }
  const employees = directory.employees.filter((employee) =>
    `${employee.name} ${employee.email}`.toLowerCase().includes(employeeSearch.trim().toLowerCase())
  );
  const customRoles = new Map(directory.roles.map((role) => [role.id, role]));
  const employee = draft?.kind === "employee" ? draft.employee : null;
  const employeeHistory = employee ? directory.history.filter((entry) => entry.actor_id === employee.id) : [];
  const employeesById = new Map(directory.employees.map((item) => [item.id, item]));
  const inherited = employee
    ? new Set([...(directory.system[employee.role] ?? []), ...(customRoles.get(employee.custom_role ?? "")?.permissions ?? [])])
    : new Set<string>();

  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} className="space-y-5">
      <div role="tablist" aria-label={pick("إدارة المستخدمين", "User management")} className="flex flex-wrap gap-2 border-b border-white/15 pb-2">
        {(["employees", "roles"] as const).map((name) => (
          <button key={name} id={`users-tab-${name}`} type="button" role="tab" aria-selected={tab === name}
            aria-controls="users-tab-panel" tabIndex={tab === name ? 0 : -1}
            className={tab === name ? "admin-button-primary" : "admin-button-secondary"}
            onClick={() => setTab(name)} onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "employees" : event.key === "End" ? "roles" : name === "employees" ? "roles" : "employees";
              setTab(next);
              document.getElementById(`users-tab-${next}`)?.focus();
            }}>
            {name === "employees" ? pick("الموظفين", "Employees") : pick("الأدوار والتخصيص", "Roles and customization")}
          </button>
        ))}
      </div>
      {!draft && error && <p role="alert" className="text-red-300">{error}</p>}
      {success && <p role="status" className="text-emerald-300">{success}</p>}


      <div role="tabpanel" id="users-tab-panel" aria-labelledby={`users-tab-${tab}`} className="space-y-4">
        {tab === "employees" ? <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-56 flex-1 items-start gap-2 sm:max-w-md">
              <input className={inputClass} aria-label={pick("بحث الموظفين", "Find employees")} placeholder={pick("ابحث بالاسم أو البريد", "Search by name or email")} value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} />
        <button type="button" disabled={busy} className="admin-button-secondary"
          onClick={() => void perform(null, pick("تم التحديث.", "Refreshed."))}>{pick("تحديث", "Refresh")}</button>
            </div>
            <div className="ms-auto">
      {permissions.has("users.create") && <EmployeeCreateForm onCreated={async (email) => {
        await load();
        setEmployeeSearch(email);
      }} />}
            </div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/15">
            <table className="w-full min-w-[36rem] text-start text-sm">
              <thead className="border-b border-white/15 bg-white/5">
                <tr>
                  {[pick("الموظف", "Employee"), pick("الدور الأساسي", "System role"), pick("الدور المخصص", "Custom role"), pick("الحالة", "Status"), pick("إجراء", "Action")].map((label) => <th key={label} scope="col" className="px-3 py-2 text-start font-semibold">{label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {employees.map((item) => <tr key={item.id}>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{item.name || item.email}</p>
                    {item.name && <p className="break-all text-xs text-white/65" dir="ltr">{item.email}</p>}
                  </td>
                  <td className="px-3 py-3">{item.role === "owner" ? pick("مالك", "Owner") : (systemRoles.find(([value]) => value === item.role)?.[lang === "ar" ? 1 : 2] ?? item.role)}</td>
                  <td className="px-3 py-3">{customRoles.get(item.custom_role ?? "")?.name ?? "?"}</td>
                  <td className="px-3 py-3">{item.active ? pick("نشط", "Active") : pick("موقوف", "Suspended")}</td>
                  <td className="px-3 py-3">
                    <button type="button" disabled={busy} aria-haspopup="dialog" className="admin-button-secondary"
                      onClick={() => begin({ kind: "employee", employee: item })}>
                      {item.role !== "owner" && (canEditEmployee || owner) ? pick("تعديل", "Edit") : pick("عرض", "View")}
                    </button>
                  </td>
                </tr>)}
                {employees.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center">{pick("لا يوجد موظفون مطابقون.", "No matching employees.")}</td></tr>}
              </tbody>
            </table>
          </div>
        </> : <>
          <div className="flex">
            <button type="button" aria-haspopup="dialog" disabled={busy || !can("manage")} className="admin-button-primary ms-auto"
              onClick={() => begin({ kind: "role", id: null, name: "", permissions: [] })}>{pick("إضافة دور مخصص", "Add custom role")}</button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/15">
            <table className="w-full min-w-[28rem] text-sm">
              <thead className="border-b border-white/15 bg-white/5">
                <tr>{[pick("الدور المخصص", "Custom role"), pick("الصلاحيات", "Permissions"), pick("الإجراءات", "Actions")].map((label) => <th key={label} scope="col" className="px-3 py-2 text-start font-semibold">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {directory.roles.map((role) => <tr key={role.id}>
                  <td className="px-3 py-3 font-semibold">{role.name}</td>
                  <td className="px-3 py-3">{role.permissions.length}</td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || !can("manage") || !role.editable} aria-haspopup="dialog" className="admin-button-secondary" onClick={() => begin({ kind: "role", ...role })}>{pick("تعديل", "Edit")}</button>
              <button type="button" disabled={busy || !can("manage")} className="admin-button-secondary" onClick={() => begin({ kind: "role", ...role, id: null, name: `${role.name} ${pick("(نسخة)", "(copy)")}` })}>{pick("نسخ", "Duplicate")}</button>
              <button type="button" disabled={busy || !can("manage") || !role.editable || directory.employees.some((item) => item.custom_role === role.id)} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("حذف هذا الدور؟", "Delete this role?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("awexen_rbac_delete_role", { target_role_id: role.id });
                  if (!result || result.error) throw new Error(result?.error?.message);
                }, pick("تم حذف الدور.", "Role deleted."));
              }}>{pick("حذف", "Delete")}</button>
                  </div></td>
                </tr>)}
                {directory.roles.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center">{pick("لا توجد أدوار مخصصة.", "No custom roles yet.")}</td></tr>}
              </tbody>
            </table>
          </div>
        </>}
      </div>

      {draft && <UserManagementDialog
        title={draft.kind === "employee" ? draft.employee.name || draft.employee.email : draft.scopeFor
          ? pick("نطاق التفويض", "Delegation scope")
          : draft.id ? pick("تعديل دور مخصص", "Edit custom role") : pick("إضافة دور مخصص", "Add custom role")}
        closeLabel={pick("إغلاق", "Close")} busy={busy} onClose={() => begin(null)}>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {success && <p role="status" className="text-emerald-300">{success}</p>}
        {employee && <div className="space-y-2">
          <p className="break-all text-sm" dir="ltr">{employee.email}</p>
          <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || dirty || employee.role === "owner" || !can("suspend")} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("تغيير حالة وصول الموظف؟", "Change this employee's staff access status?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("set_awexen_user_access", { target_user_id: employee.id, new_role: employee.role, active: !employee.active });
                  if (!result || result.error) throw new Error(result?.error?.message);
                  setDraft(null);
                }, pick("تم تحديث حالة الوصول.", "Staff access status updated."));
              }}>{employee.active ? pick("إيقاف", "Suspend") : pick("تفعيل", "Activate")}</button>
              <button type="button" disabled={busy || employee.role === "owner" || employee.outsideDirectory || !can("revoke_sessions")} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("إلغاء وصول جلسات الإدارة الحالية؟", "Revoke current staff sessions?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("awexen_revoke_employee_sessions", { target_user_id: employee.id });
                  if (!result || result.error) throw new Error(result?.error?.message);
                }, pick("تم إلغاء جلسات الإدارة.", "Staff sessions revoked."));
              }}>{pick("إلغاء جلسات الإدارة", "Revoke staff sessions")}</button>
              {owner && employee.role === "admin" && <button type="button" disabled={busy} className="admin-button-secondary"
                onClick={() => begin({ kind: "role", id: null, scopeFor: employee.id, name: employee.name || employee.email, permissions: employee.delegation_scope })}>
                {pick("نطاق التفويض", "Delegation scope")}
              </button>}
              {!employee.outsideDirectory && permissions.has("users.reset_password") && <button type="button" disabled={busy || employee.role === "owner"} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("إرسال رسالة إعادة تعيين كلمة المرور؟", "Send a password reset email?"))) return;
                void perform(async () => {
                  const result = await supabase?.functions.invoke("employee-management", { body: { action: "reset", employeeId: employee.id } });
                  if (!result || result.error) throw new Error(pick("تعذّر إرسال الرسالة.", "Could not send the reset email."));
                }, pick("تم إرسال رسالة إعادة التعيين.", "Reset email sent."));
              }}>{pick("إعادة تعيين كلمة المرور", "Reset password")}</button>}
          </div>
          {can("view_audit") && <details className="rounded-lg border border-white/10 p-3">
            <summary>{pick("آخر إجراءات الموظف الإدارية", "Recent administrative actions by this employee")}</summary>
            {employeeHistory.length === 0 && <p className="mt-2 text-sm">{pick("لا توجد إجراءات مسجلة لهذا الموظف.", "No recorded actions for this employee.")}</p>}
            <ul className="mt-2 max-h-44 overflow-auto text-sm">
              {employeeHistory.map((entry, index) => <li key={`${entry.occurred_at}-${index}`} className="break-all py-1">
                <time dateTime={entry.occurred_at}>{new Date(entry.occurred_at).toLocaleString(lang)}</time> ? {lang === "ar" ? auditOperations[entry.operation] ?? entry.operation : entry.operation} ? {employeesById.get(entry.target_id)?.name || entry.target_id}
              </li>)}
            </ul>
          </details>}
        </div>}
        {employee?.role !== "owner" && <form onSubmit={save} className="space-y-3">
        <label className="block text-sm">
          {draft.kind === "role" && draft.scopeFor ? pick("نطاق التفويض", "Delegation scope") : draft.kind === "role" ? pick("اسم الدور", "Role name") : pick("اسم الموظف", "Employee name")}
          <input required disabled={draft.kind === "role" ? Boolean(draft.scopeFor) : draft.employee.outsideDirectory || !can("edit")} className={inputClass} maxLength={draft.kind === "role" ? 80 : 180} value={draft.kind === "role" ? draft.name : draft.employee.name}
            onChange={(event) => update(draft.kind === "role" ? { ...draft, name: event.target.value } : { ...draft, employee: { ...draft.employee, name: event.target.value } })} />
        </label>
        {owner && employee && <label className="block text-sm">
          {pick("الدور الأساسي", "System role")}
          <select className={inputClass} value={employee.role} disabled={busy || dirty} onChange={(event) => {
            const newRole = event.target.value;
            if (!window.confirm(pick("تغيير الدور الأساسي؟", "Change the system role?"))) return;
            void perform(async () => {
              const result = await supabase?.rpc("set_awexen_user_access", {
                target_user_id: employee.id, new_role: newRole, active: employee.active,
              });
              if (!result || result.error) throw new Error(result?.error?.message);
              setDraft(null);
            }, pick("تم تحديث الدور الأساسي.", "System role updated."));
          }}>
            {systemRoles.map(([value, ar, en]) => <option key={value} value={value}>{pick(ar, en)}</option>)}
          </select>
        </label>}
        {employee && !employee.outsideDirectory && <label className="block text-sm">
          {pick("الدور المخصص", "Custom role")}
          <select disabled={!can("assign_role")} className={inputClass} value={employee.custom_role ?? ""} onChange={(event) => update({ kind: "employee", employee: { ...employee, custom_role: event.target.value || null } })}>
            <option value="">{pick("بدون دور مخصص", "No custom role")}</option>
            {directory.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>}
        {!employee?.outsideDirectory && <>
          <input className={inputClass} aria-label={pick("بحث الصلاحيات", "Search permissions")} placeholder={pick("بحث الصلاحيات", "Search permissions")} value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className="grid max-h-[55vh] gap-3 overflow-auto md:grid-cols-2">
            {[...grouped].map(([module, keys]) => <fieldset key={module} className="rounded-lg border border-white/10 p-3">
              <legend className="px-1 text-sm font-semibold">{lang === "ar" ? modules[module] ?? format(module) : format(module)}</legend>
              {draft.kind === "role" && <div className="mb-2 flex flex-wrap gap-2">
                <button type="button" className="admin-button-secondary" onClick={() => update({ ...draft, permissions: [...new Set([...draft.permissions, ...keys])] })}>{pick("تحديد المعروض", "Select shown")}</button>
                <button type="button" className="admin-button-secondary" onClick={() => update({ ...draft, permissions: draft.permissions.filter((key) => !keys.includes(key)) })}>{pick("إلغاء تحديد المعروض", "Clear shown")}</button>
              </div>}
              {keys.map((key) => {
                const action = key.split(".")[1];
                const label = lang === "ar" ? actions[action] ?? format(action) : format(action);
                if (draft.kind === "role") return <label key={key} className="flex items-center gap-2 py-1 text-sm">
                  <input type="checkbox" checked={draft.permissions.includes(key)} onChange={(event) => update({
                    ...draft, permissions: event.target.checked ? [...draft.permissions, key] : draft.permissions.filter((item) => item !== key),
                  })} />{label}
                </label>;
                const current = draft.employee;
                const effective = current.active && (current.overrides[key] ?? inherited.has(key));
                return <label key={key} className="grid grid-cols-[1fr_auto] items-center gap-2 py-1 text-sm">
                  <span>{label} <small className="text-white/55">{effective ? pick("مسموح", "Allowed") : pick("محظور", "Denied")}</small></span>
                  <select disabled={!can("assign_permission")} className={inputClass} value={key in current.overrides ? String(current.overrides[key]) : "inherit"} onChange={(event) => {
                    const overrides = { ...current.overrides };
                    if (event.target.value === "inherit") delete overrides[key];
                    else overrides[key] = event.target.value === "true";
                    update({ kind: "employee", employee: { ...current, overrides } });
                  }}>
                    <option value="inherit">{pick("توريث", "Inherit")}</option>
                    <option value="true">{pick("سماح", "Allow")}</option>
                    <option value="false">{pick("منع", "Deny")}</option>
                  </select>
                </label>;
              })}
            </fieldset>)}
            {grouped.size === 0 && <p>{pick("لا توجد صلاحيات مطابقة.", "No matching permissions.")}</p>}
          </div>
        </>}
        <div className="flex gap-2">
          {!employee?.outsideDirectory && <button disabled={busy || (draft.kind === "employee" && !canEditEmployee)} type="submit" className="admin-button-primary">{pick("حفظ", "Save")}</button>}
          <button disabled={busy} type="button" className="admin-button-secondary" onClick={() => begin(null)}>{pick("إلغاء", "Cancel")}</button>
        </div>
        </form>}
      </UserManagementDialog>}
      {can("view_audit") && <details className="rounded-lg border border-white/10 p-3">
        <summary>{pick("سجل النشاط", "Activity history")}</summary>
        {directory.history.length === 0 && <p>{pick("لا يوجد نشاط بعد.", "No activity yet.")}</p>}
        <ul className="max-h-64 overflow-auto text-sm">
          {directory.history.map((entry, index) => <li key={`${entry.occurred_at}-${index}`} className="break-all py-1">
            <time dateTime={entry.occurred_at}>{new Date(entry.occurred_at).toLocaleString(lang)}</time> · {lang === "ar" ? auditOperations[entry.operation] ?? entry.operation : entry.operation} · {entry.actor_id ?? "–"} → {entry.target_id}
          </li>)}
        </ul>
      </details>}
    </div>
  );
}
