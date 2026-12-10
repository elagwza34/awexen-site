import { useStaticDocumentHandoff } from "../lib/removeStaticDocument";
import PageHero from "../components/PageHero";
import CTA from "../components/CTA";
import { useLanguage } from "../context/LanguageContext";

import { privacyClauses as items } from "../data/legalDocuments";

export default function PrivacyPolicy() {
  useStaticDocumentHandoff();
  const { lang } = useLanguage();
  return (
    <>
      <PageHero
        badge="سياسة الخصوصية"
        title="حماية بياناتك"
        highlight="أولوية"
        desc="نلتزم بحماية معلومات العملاء والعملاء المحتملين وفق أفضل الممارسات الرقمية واعتبارات الخصوصية.
"
        crumbs={[{ label: "الرئيسية", to: "/" }, { label: "سياسة الخصوصية" }]}
      />

      <section className="bg-white py-20 sm:py-24">
        <div dir={lang === "ar" ? "rtl" : "ltr"} className="container-x mb-8 max-w-4xl rounded-2xl border border-ink-100 p-6 text-sm leading-7">
          <h2 className="mb-3 font-bold">{lang === "ar" ? "التحليلات والتسويق الاختياري" : "Optional analytics and marketing"}</h2>
          <p>{lang === "ar" ? "عند تفعيل القياس، نحمّل Google Analytics عبر Google Tag Manager وMeta Pixel بعد موافقتك. يمكنك استخدام الخدمات وإرسال النماذج عند الرفض. يقيس Google الصفحات والإحالات والتفاعل ونجاح الطلبات. عند قبول قياس التسويق وإرسال نموذج تواصل أو عرض سعر بنجاح، قد نرسل إلى Meta حدث الإرسال وبصمة مشفّرة للبريد الإلكتروني أو الهاتف ومعرّفات القياس المتاحة لمطابقة الحدث. لا تشمل أحداث القياس نص رسالتك أو إجابات النموذج." : "When measurement is enabled, Google Analytics through Google Tag Manager and Meta Pixel load after acceptance. You can use our services and submit forms after rejecting. Google measures pages, referrals, engagement and successful requests. If you accept marketing measurement and submit a contact or quote form successfully, we may send Meta the submission event, a hashed email address or phone number, and available measurement identifiers to match the event. Measurement events omit your message and form answers."}</p>
          <p className="mt-3">{lang === "ar" ? "إذا أرسلت نموذج عملاء محتملين على Facebook أو Instagram، فقد نستورد بيانات النموذج إلى نظام إدارة العملاء للرد على طلبك. عند وجود أساس قانوني موثق، قد نشارك مع Meta معرّف العميل الأصلي ونتيجة التأهيل أو البيع لقياس أداء الحملة." : "If you submit a lead form on Facebook or Instagram, we may import the form information into our CRM to respond to your request. When we have a documented lawful basis, we may share the original lead identifier and qualification or sales outcome with Meta to measure campaign performance."}</p>
          <p className="mt-3">{lang === "ar" ? "نحفظ اختيارك على جهازك لمدة 180 يومًا. يمكنك فتح «اختيار الخصوصية» في أي صفحة ثم الرفض لسحب الموافقة. عند السحب نوقف الأحداث ونزيل ملفات القياس المعروفة التي يمكن للموقع الوصول إليها، وقد نعيد تحميل الصفحة لإيقاف الشيفرات المحملة. لا يؤدي السحب إلى حذف بيانات سبق إرسالها؛ تواصل معنا لطلبات البيانات. خدمات القياس قد تعالج معرفات الأجهزة وعناوين IP وفق سياساتها." : "Your choice is saved on this device for 180 days. Reopen Privacy choice on any page and reject to withdraw. Withdrawal stops events and removes known accessible measurement cookies; the page may reload to remove loaded tracking code. Withdrawal does not delete previously transmitted data; contact us for data requests. Measurement providers may process device identifiers and IP addresses under their policies."}</p>
          <p className="mt-3"><a href="https://policies.google.com/privacy" className="underline">Google privacy</a> · <a href="https://www.facebook.com/privacy/policy/" className="underline">Meta privacy</a></p>
        </div>
        <div className="container-x max-w-4xl">
          <div className="rounded-3xl border border-ink-100 bg-white p-7 sm:p-10">
            <p className="text-[15px] leading-8 text-ink-600">
              نرحب بك في awexen.com، ونسعى إلى حماية خصوصيتك في جميع التفاعلات مع موقعنا وخدماتنا. توضح هذه السياسة كيف نجمع المعلومات، وكيف نستخدمها، وما هي حقوقك تجاهها.
            </p>

            <div className="mt-8 space-y-6">
              {items.map((item) => (
                <div key={item.title} className="border-b border-ink-100 pb-6 last:border-b-0 last:pb-0">
                  <h2 className="text-[18px] font-extrabold text-ink-900">{item.title}</h2>
                  <p className="mt-2 text-[15px] leading-8 text-ink-600">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 rounded-2xl bg-ink-50 p-5">
              <h3 className="text-[17px] font-extrabold text-ink-900">التواصل</h3>
              <p className="mt-2 text-[15px] leading-8 text-ink-600">
                إذا كان لديك سؤال أو طلب بخصوص سياسة الخصوصية، يمكنك التواصل معنا عبر البريد الإلكتروني: info@awexen.com أو عبر نموذج التواصل داخل الموقع.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CTA />
    </>
  );
}
