import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "../context/LanguageContext";
import EmployeeCreateForm from "./EmployeeCreateForm";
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

const inputClass = "w-full rounded-lg border border-white/15 bg-ink-950 px-3 py-2 text-sm";
const modules: Record<string, string> = {
  overview: "نظرة عامة", analytics: "التحليلات", monitoring: "المراقبة", messages: "الرسائل",
  support: "الدعم", quotes: "عروض الأسعار", calculator: "الحاسبة", offers: "العروض", initiative: "المبادرة",
  newsletter: "النشرة البريدية", clients: "العملاء", portfolio: "المشاريع", blog: "المدونة",
  trusted_logos: "شعارات العملاء", jobs: "الوظائف", applications: "طلبات التوظيف", ai: "الذكاء الاصطناعي",
  knowledge: "قاعدة المعرفة", inquiries: "الاستفسارات", pricing: "الأسعار", users: "الموظفون", settings: "الإعدادات",
};
const actions: Record<string, string> = {
  view: "عرض", create: "إنشاء", edit: "تعديل", delete: "حذف", approve: "موافقة", reject: "رفض",
  publish: "نشر", export: "تصدير", manage: "إدارة", view_sensitive: "عرض البيانات الحساسة",
  view_financial: "عرض البيانات المالية", assign_role: "تعيين دور", assign_permission: "تعيين صلاحية",
  suspend: "إيقاف", reset_password: "إعادة تعيين كلمة المرور", revoke_sessions: "إلغاء الجلسات", view_audit: "عرض السجل",
};
const format = (key: string) => key.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());

export default function PermissionManager({ permissions, owner }: { permissions: ReadonlySet<string>; owner: boolean }) {
  const { lang, pick } = useLanguage();
  const can = (action: string) => owner || permissions.has(`users.${action}`);
  const canAssignAccess = ["assign_role", "assign_permission"].some(can);
  const canEditEmployee = can("edit") || canAssignAccess;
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
    const result = await supabase.rpc("awexen_rbac_directory");
    if (result.error) throw new Error(result.error.message);
    setDirectory(result.data as Directory);
  }, []);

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
  };
  const update = (next: Draft) => { setDraft(next); setDirty(true); };

  const perform = async (operation: () => Promise<void>, message: string) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await operation();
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
    if (!draft || !supabase) return;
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
  const employee = draft?.kind === "employee" ? draft.employee : null;
  const inherited = employee
    ? new Set([...(directory.system[employee.role] ?? []), ...(directory.roles.find((role) => role.id === employee.custom_role)?.permissions ?? [])])
    : new Set<string>();

  return (
    <section dir={lang === "ar" ? "rtl" : "ltr"} className="space-y-5 border-t border-white/10 pt-5">
      <h2 className="text-lg font-bold">{pick("إدارة الموظفين والصلاحيات", "Employee and permission management")}</h2>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {success && <p role="status" className="text-emerald-300">{success}</p>}
      {permissions.has("users.create") && <EmployeeCreateForm onCreated={async (email) => {
        await load();
        setEmployeeSearch(email);
      }} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <input className={inputClass} aria-label={pick("بحث الموظفين", "Find employees")} placeholder={pick("بحث الموظفين", "Find employees")} value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} />
          <ul className="max-h-72 space-y-2 overflow-auto">
            {employees.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 break-all text-sm">{item.name || item.email} · {item.active ? pick("نشط", "Active") : pick("موقوف", "Suspended")}</span>
              <button type="button" disabled={busy || item.role === "owner"} className="admin-button-secondary" onClick={() => begin({ kind: "employee", employee: item })}>
                {canAssignAccess ? pick("تعديل الموظف والصلاحيات", "Edit employee and permissions") :
                  canEditEmployee ? pick("تعديل الموظف", "Edit employee") : pick("عرض", "View")}
              </button>
              <button type="button" disabled={busy || item.role === "owner" || !can("suspend")} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("تغيير حالة وصول الموظف؟", "Change this employee's staff access status?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("set_awexen_user_access", { target_user_id: item.id, new_role: item.role, active: !item.active });
                  if (!result || result.error) throw new Error(result?.error?.message);
                }, pick("تم تحديث حالة الوصول.", "Staff access status updated."));
              }}>{item.active ? pick("إيقاف", "Suspend") : pick("تفعيل", "Activate")}</button>
              <button type="button" disabled={busy || item.role === "owner" || !can("revoke_sessions")} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("إلغاء وصول جلسات الإدارة الحالية؟", "Revoke current staff sessions?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("awexen_revoke_employee_sessions", { target_user_id: item.id });
                  if (!result || result.error) throw new Error(result?.error?.message);
                }, pick("تم إلغاء جلسات الإدارة.", "Staff sessions revoked."));
              }}>{pick("إلغاء جلسات الإدارة", "Revoke staff sessions")}</button>
              {owner && item.role === "admin" && <button type="button" disabled={busy} className="admin-button-secondary"
                onClick={() => begin({ kind: "role", id: null, scopeFor: item.id, name: item.name || item.email, permissions: item.delegation_scope })}>
                {pick("نطاق التفويض", "Delegation scope")}
              </button>}
              {permissions.has("users.reset_password") && <button type="button" disabled={busy || item.role === "owner"} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("إرسال رسالة إعادة تعيين كلمة المرور؟", "Send a password reset email?"))) return;
                void perform(async () => {
                  const result = await supabase?.functions.invoke("employee-management", { body: { action: "reset", employeeId: item.id } });
                  if (!result || result.error) throw new Error(pick("تعذّر إرسال الرسالة.", "Could not send the reset email."));
                }, pick("تم إرسال رسالة إعادة التعيين.", "Reset email sent."));
              }}>{pick("إعادة تعيين كلمة المرور", "Reset password")}</button>}
            </li>)}
            {employees.length === 0 && <li>{pick("لا يوجد موظفون مطابقون.", "No matching employees.")}</li>}
          </ul>
        </div>
        <div className="space-y-2">
          <button type="button" disabled={busy || !can("manage")} className="admin-button-secondary" onClick={() => begin({ kind: "role", id: null, name: "", permissions: [] })}>{pick("إضافة دور مخصص", "Add custom role")}</button>
          <ul className="max-h-72 space-y-2 overflow-auto">
            {directory.roles.map((role) => <li key={role.id} className="flex flex-wrap items-center gap-2">
              <span className="flex-1 text-sm">{role.name}</span>
              <button type="button" disabled={busy || !can("manage") || !role.editable} className="admin-button-secondary" onClick={() => begin({ kind: "role", ...role })}>{pick("تعديل", "Edit")}</button>
              <button type="button" disabled={busy || !can("manage")} className="admin-button-secondary" onClick={() => begin({ kind: "role", ...role, id: null, name: `${role.name} ${pick("(نسخة)", "(copy)")}` })}>{pick("نسخ", "Duplicate")}</button>
              <button type="button" disabled={busy || !can("manage") || !role.editable || directory.employees.some((item) => item.custom_role === role.id)} className="admin-button-secondary" onClick={() => {
                if (!window.confirm(pick("حذف هذا الدور؟", "Delete this role?"))) return;
                void perform(async () => {
                  const result = await supabase?.rpc("awexen_rbac_delete_role", { target_role_id: role.id });
                  if (!result || result.error) throw new Error(result?.error?.message);
                }, pick("تم حذف الدور.", "Role deleted."));
              }}>{pick("حذف", "Delete")}</button>
            </li>)}
            {directory.roles.length === 0 && <li>{pick("لا توجد أدوار مخصصة.", "No custom roles yet.")}</li>}
          </ul>
        </div>
      </div>

      {draft && <form onSubmit={save} className="space-y-3 rounded-xl border border-white/10 p-4">
        <label className="block text-sm">
          {draft.kind === "role" && draft.scopeFor ? pick("نطاق التفويض", "Delegation scope") : draft.kind === "role" ? pick("اسم الدور", "Role name") : pick("اسم الموظف", "Employee name")}
          <input required disabled={draft.kind === "role" ? Boolean(draft.scopeFor) : !can("edit")} className={inputClass} maxLength={draft.kind === "role" ? 80 : 180} value={draft.kind === "role" ? draft.name : draft.employee.name}
            onChange={(event) => update(draft.kind === "role" ? { ...draft, name: event.target.value } : { ...draft, employee: { ...draft.employee, name: event.target.value } })} />
        </label>
        {employee && <label className="block text-sm">
          {pick("الدور المخصص", "Custom role")}
          <select disabled={!can("assign_role")} className={inputClass} value={employee.custom_role ?? ""} onChange={(event) => update({ kind: "employee", employee: { ...employee, custom_role: event.target.value || null } })}>
            <option value="">{pick("بدون دور مخصص", "No custom role")}</option>
            {directory.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>}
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
        <div className="flex gap-2">
          <button disabled={busy || (draft.kind === "employee" && !canEditEmployee)} type="submit" className="admin-button-primary">{pick("حفظ", "Save")}</button>
          <button disabled={busy} type="button" className="admin-button-secondary" onClick={() => begin(null)}>{pick("إلغاء", "Cancel")}</button>
        </div>
      </form>}
      {can("view_audit") && <details className="rounded-lg border border-white/10 p-3">
        <summary>{pick("سجل النشاط", "Activity history")}</summary>
        {directory.history.length === 0 && <p>{pick("لا يوجد نشاط بعد.", "No activity yet.")}</p>}
        <ul className="max-h-64 overflow-auto text-sm">
          {directory.history.map((entry, index) => <li key={`${entry.occurred_at}-${index}`} className="break-all py-1">
            <time dateTime={entry.occurred_at}>{new Date(entry.occurred_at).toLocaleString(lang)}</time> · {entry.operation} · {entry.actor_id ?? "–"} → {entry.target_id}
          </li>)}
        </ul>
      </details>}
    </section>
  );
}
