import { useState } from "react";
import { useLanguage } from "../context/LanguageContext";
import { supabase } from "../lib/supabase";

const inputClass = "w-full rounded-lg border border-white/15 bg-ink-950 px-3 py-2 text-sm";

export default function EmployeeInviteForm({ onInvited }: { onInvited?: () => Promise<void> }) {
  const { lang, pick } = useLanguage();
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  return (
    <section dir={lang === "ar" ? "rtl" : "ltr"} className="space-y-2">
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {success && <p role="status" className="text-emerald-300">{success}</p>}
      <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        setSuccess("");
        void (async () => {
          const result = await supabase?.functions.invoke("employee-management", {
            body: { action: "invite", name: inviteName, email: inviteEmail },
          });
          if (!result || result.error) throw new Error(pick("تعذّر إرسال الدعوة أو تسجيل الموظف.", "Could not send the invitation or record the employee."));
          setInviteName("");
          setInviteEmail("");
          setSuccess(pick("تم إرسال الدعوة.", "Invitation sent."));
          await onInvited?.().catch(() => {
            setError(pick("تم إرسال الدعوة. تعذّر تحديث قائمة الموظفين.", "Invitation sent. The employee directory could not refresh."));
          });
        })().catch(() => {
          setError(pick("تعذّر إرسال الدعوة أو تسجيل الموظف.", "Could not send the invitation or record the employee."));
        }).finally(() => setBusy(false));
      }}>
        <input required maxLength={180} aria-label={pick("اسم الموظف", "Employee name")} placeholder={pick("اسم الموظف", "Employee name")} className={inputClass} value={inviteName} onChange={(event) => setInviteName(event.target.value)} />
        <input required type="email" aria-label={pick("بريد الموظف", "Employee email")} placeholder={pick("بريد الموظف", "Employee email")} className={inputClass} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
        <button disabled={busy} className="admin-button-primary">{pick("إرسال دعوة", "Invite employee")}</button>
      </form>
    </section>
  );
}
