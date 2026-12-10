import { useState } from "react";
import { Bell } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "../../context/LanguageContext";
import { metaRpc } from "./api";

const labels = {
  new_lead: ["عميل محتمل جديد", "New lead"],
  hot_lead: ["عميل محتمل عالي الأولوية", "Hot lead"],
  assigned: ["تم تعيين عميل محتمل لك", "Lead assigned to you"],
  due: ["متابعة مستحقة اليوم", "Follow-up due today"],
  overdue: ["متابعة متأخرة", "Follow-up overdue"],
  webhook_failure: ["فشل استيراد عميل من Meta", "Meta lead import failed"],
  capi_failure: ["فشل إرسال حدث إلى Meta", "Meta conversion delivery failed"],
  sync_failure: ["فشلت مزامنة بيانات Meta", "Meta synchronization failed"],
  credentials: ["بيانات اعتماد Meta تحتاج إلى مراجعة", "Meta credentials need attention"],
} as const;

type Notice = { id: string; type: keyof typeof labels; created_at: string; seen: boolean };

export default function CrmNotifications({ userId }: { userId: string }) {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const key = ["crm-notifications", userId];
  const query = useQuery({
    queryKey: key, queryFn: () => metaRpc<Notice[]>("awexen_crm_notifications"), refetchInterval: 30_000,
  });
  const mark = useMutation({
    mutationFn: (notice: string) => metaRpc("awexen_crm_mark_notice", { notice }),
    onSuccess: () => cache.invalidateQueries({ queryKey: key }),
  });
  const unread = query.data?.filter(notice => !notice.seen).length ?? 0;
  const t = (ar: string, en: string) => lang === "ar" ? ar : en;
  return <section className="my-3">
    <button type="button" className="admin-button-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Bell size={16} />{t("إشعارات المبيعات", "Sales notifications")}
      {unread > 0 && <span aria-live="polite">{unread}</span>}
    </button>
    {open && <div className="crm-card mt-2">
      {query.isPending && <p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
      {(query.isError || mark.isError) && <p role="alert">{t("تعذر تحديث الإشعارات.", "Could not update notifications.")}</p>}
      {query.data?.length === 0 && <p>{t("لا توجد إشعارات.", "No notifications.")}</p>}
      <ul>{query.data?.map(notice => <li key={notice.id} className="crm-report-row">
        <span>{labels[notice.type]?.[lang === "ar" ? 0 : 1] ?? notice.type}</span>
        <time dateTime={notice.created_at}>{new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(notice.created_at))}</time>
        {!notice.seen && <button type="button" className="crm-text-button" disabled={mark.isPending}
          onClick={() => mark.mutate(notice.id)}>{t("تمت القراءة", "Mark as read")}</button>}
      </li>)}</ul>
    </div>}
  </section>;
}
