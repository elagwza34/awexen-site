# Awexen

Company website and business administration platform.

## Components

- `frontend/` contains the React application.
- `supabase/` contains Auth-integrated database migrations, Edge Functions and Storage policies.
- `backend/` contains the retained Django business API.

## تشغيل الواجهة

انسخ `frontend/.env.example` إلى `frontend/.env` وضع رابط Supabase والمفتاح العام فقط، ثم:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

لا تضع `service_role` أو كلمة مرور قاعدة البيانات في أي متغير يبدأ بـ`VITE_`.

## المتصفحات المدعومة

واجهة الموقع تستخدم Tailwind v4 فيخرج CSS فيه `oklch` و`color-mix()` و`:has()`، وهي غير مدعومة في الإصدارات القديمة. الحد الأدنى المدعوم:

| المتصفح | أقل إصدار |
| --- | --- |
| Safari / iOS Safari | 16.4 |
| Chrome | 111 |
| Edge | 111 |
| Firefox | 128 |
| Android WebView | Chrome 111 أو أحدث |

المتصفحات الأقدم من ذلك تعرض شاشة إرشادية بسيطة (بدون React) تطلب التحديث، ولو تعذّر تحميل التطبيق تظهر شاشة استرداد فيها زر إعادة محاولة وزر مسح الكاش بدل شاشة بيضاء. التحقق الآلي يتم بـ Playwright على Chromium وFirefox وWebKit.

## Deployment and checks

See [deployment instructions](docs/deployment-supabase-hostinger.md) and the [data removal and restore plan](docs/audits/lms-removal/README.md).

Run `npm run test:unit`, `npm exec tsc -- --noEmit`, and `npm run build` from `frontend/`. Use a disposable database for migration tests.
