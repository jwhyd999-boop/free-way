# FREE WAY — تقرير فحص الأساس القديم

تاريخ الفحص: 16 ديسمبر 2026 · المصدر: كلون الريبو `jwhyd999-boop/free-way` @ `3d4c365` + `npm ci` + `npm run build` ناجح.

## ١. الستاك المتحقق منه

| الطبقة | المستخدم حالياً |
|---|---|
| الواجهة | React 19.3 + TypeScript 7 + Vite 8 (rolldown) |
| الحالة | zustand 5 (نسخة كاملة من كل الجداول في الذاكرة) |
| التخزين | Dexie 4 — قاعدة `freeway` (12 جدول) + `freeway-money` + `freeway-auth` |
| السيرفر | Supabase 2 (11 جدول + RLS + bucket `fw-attachments`) |
| المحرر | TipTap 3 |
| التقويم | FullCalendar |
| السحب | dnd-kit |
| الرسوم | recharts 3 |
| الحركة | framer-motion |
| التنسيق | ٨ ملفات CSS يدوية + Tailwind 4 (مستخدم في ٣ سطور) |
| الشل | Android WebView نيتف: `MiniServer` على 127.0.0.1 + Java (widget, reminders, focus service, session vault) |

## ٢. أرقام البيلد قبل أي تغيير

- JS: **2,071.89 kB** (621.33 kB gzip) في chunk واحد.
- CSS: **178.96 kB** (29.15 kB gzip).
- ٨ ملفات خط woff2.
- مفيش code splitting، مفيش اختبارات، مفيش CI.

## ٣. الديون مرتبة بخطرها على الشحن

1. **المزامنة**: last-write-wins بلا timestamps على مستوى السجل، والحقول اللي ملهاش عمود على السيرفر بتتحفظ JSON مدسوس في آخر `description` (`<!--fwjson:...-->`). خطر فقدان داتا صامت.
2. **طابور الأوفلاين** في `localStorage` بسقف 400 عنصر، وبيسقط عمليات لما يمتلي بلا إشارة.
3. **الفلوس جزيرة**: قاعدة منفصلة، خارج الستور، وخارج مسار المزامنة الموحد.
4. **هويتان بصريتان**: `tokens.css` (أورنج `#E14E1F`، ذهبي `#C9A227`، خط Cairo) مقابل `shell2.css`/`design/app.css` (ذهبي `#F0BE72`، IBM Plex). ٨ ملفات CSS بتوكنز متضاربة.
5. **هوية مستخدم مزدوجة**: حساب محلي + جلسة Supabase، والربط في `localStorage`.
6. **صفر اختبارات، صفر CI، صفر code splitting.**
7. شاشة `Dashboard` ميتة، وi18n عربي/إنجليزي رغم أن المنتج عربي فقط.
8. `android/build.sh` فيه مسارات مطلقة قديمة (`~/freeway-android`, `~/myflow-scaffold`).
9. `SUPABASE_ANON_KEY` في الكود: ده سلوك Supabase الصحيح (مفتاح عام محمي بـ RLS)، لكن أمان البيانات كله متوقف على صحة سياسات RLS، ولازم تتثبت إن كل صف مربوط بـ `user_id` ومنع أي كتابة بدونه.

## ٤. اللي لازم يفضل

Dexie `freeway` وأسماء جداولها · مشروع Supabase وجداوله وRLS · تسجيل الدخول والاستعادة وكود الدعوة · PIN lock · تصدير/استيراد النسخة الاحتياطية (مع قبول الصيغة القديمة) · شل الأندرويد كامل · `applicationId` والـ keystore وversionCode · خط IBM Plex Sans Arabic · RTL · شكل التصميم المعتمد في `app-preview-e4d95944.html`.
