import { useState } from "react";
import { UserRoundPlus } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import UserManagementDialog from "./UserManagementDialog";
import { supabase } from "../lib/supabase";

const inputClass = "w-full rounded-lg border border-white/15 bg-ink-950 px-3 py-2 text-sm";

export default function EmployeeCreateForm({ onCreated }: { onCreated?: (email: string) => Promise<void> }) {
  const { lang, pick } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [employeeEmail, setEmployeeEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  return (
    <section dir={lang === "ar" ? "rtl" : "ltr"} className="space-y-2">
      <button type="button" className="admin-button-primary" aria-haspopup="dialog" disabled={busy}
        onClick={() => {
          setError("");
          setSuccess("");
          setPassword("");
          setIsOpen(true);
        }}>
        <UserRoundPlus aria-hidden="true" className="h-4 w-4" />
        {pick("إضافة موظف", "Add employee")}
      </button>
      {!isOpen && error && <p role="alert" className="text-red-300">{error}</p>}
      {success && <p role="status" className="text-emerald-300">{success}</p>}
      {isOpen && <UserManagementDialog title={pick("إضافة موظف", "Add employee")} closeLabel={pick("إغلاق", "Close")} busy={busy} onClose={() => {
        setPassword("");
        setIsOpen(false);
      }}>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        if (busy || !isOpen) return;
        setBusy(true);
        setError("");
        setSuccess("");
        const email = employeeEmail.trim().toLowerCase();
        if (password.trim().length < 12 || new TextEncoder().encode(password).length > 72) {
          setError(pick("استخدم كلمة مرور من 12 حرفًا على الأقل ولا تتجاوز 72 بايت.", "Use at least 12 characters and no more than 72 bytes."));
          setBusy(false);
          return;
        }
        void (async () => {
          const result = await supabase?.functions.invoke("employee-management", {
            body: { action: "create", name, email, password },
          });
          if (!result || result.error) {
            const context = result?.error?.context;
            const detail = context instanceof Response ? await context.json().catch(() => null) : null;
            if (detail?.code === "registration_incomplete") {
              setError(pick("أُنشئ الحساب، لكن سجل الموظف يحتاج إلى مراجعة قبل إعادة المحاولة.", "The account exists, but its employee record needs review before retrying."));
              return;
            }
            throw new Error("Employee creation failed");
          }
          setName("");
          setEmployeeEmail("");
          setIsOpen(false);
          setSuccess(pick("تم إنشاء الحساب. عيّن دورًا أو صلاحيات للموظف لفتح لوحة الإدارة.", "Account created. Assign a role or permissions to enable dashboard access."));
          await onCreated?.(email).catch(() => {
            setError(pick("أُنشئ الحساب، لكن تعذّر تحديث قائمة الموظفين.", "Account created, but the employee directory could not refresh."));
          });
        })().catch(() => {
          setError(pick("تعذّر إنشاء حساب الموظف. راجع البريد وكلمة المرور.", "Could not create the employee account. Check the email and password."));
        }).finally(() => {
          setPassword("");
          setBusy(false);
        });
      }}>
        <input required maxLength={180} aria-label={pick("اسم الموظف", "Employee name")} placeholder={pick("اسم الموظف", "Employee name")} className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
        <input required type="email" autoComplete="off" aria-label={pick("بريد الموظف", "Employee email")} placeholder={pick("بريد الموظف", "Employee email")} className={inputClass} value={employeeEmail} onChange={(event) => setEmployeeEmail(event.target.value)} />
        <input required type="password" autoComplete="new-password" minLength={12} maxLength={72}
          aria-label={pick("كلمة مرور الموظف", "Employee password")} placeholder={pick("كلمة المرور (12 حرفًا على الأقل)", "Password (at least 12 characters)")}
          className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} />
        <button type="submit" disabled={busy} className="admin-button-primary justify-self-start">{pick("إنشاء الحساب", "Create account")}</button>
      </form>
      </UserManagementDialog>}
    </section>
  );
}
