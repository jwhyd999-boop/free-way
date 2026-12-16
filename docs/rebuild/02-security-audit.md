# FREE WAY — مراجعة أمنية عدائية (17 ديسمبر 2026)

النطاق: قاعدة Supabase `cmebnrzqdfkqvolnpyvu` + العميل (الشجرة القديمة والجديدة).
القاعدة: مفيش كتابة على داتا المستخدم. كل محاولات الكتابة كانت بهدف الرفض، وكلها اترفضت.

## محاولات على السيرفر

| المحاولة | النتيجة | الدليل |
|---|---|---|
| قراءة كل جدول بالـ anon key بدون جلسة | مرفوضة | `tasks, notes, calendar_events, habits, habit_logs, settings, attachments, templates` → **HTTP 401** |
| نفس المحاولة على جداول الفلوس | مسموحة بالدور، فاضية بالبيانات | `money_accounts, money_txns, money_budgets` → **HTTP 200 `[]`** (الـpolicy على `public`) |
| إدخال صف بـ `user_id` مش بتاعك في `money_txns` | مرفوض | `42501 new row violates row-level security policy` |
| إدخال صف في `tasks` | مرفوض | `permission denied for table tasks` (anon مالوش grant) |
| قائمة ملفات على bucket `fw-attachments` بدون جلسة | فاضية | `HTTP 200 []` |
| قراءة ملف بـ public URL | مرفوض | `NoSuchBucket` (الـbucket مش عام) |
| تسجيل حساب جديد بدون كود دعوة | مرفوض | `P0001 invite_code_required` |
| استعادة كلمة سر لإيميل مش موجود | لا تكشف وجود الحساب | `HTTP 200 {}` |
| `projects` | الجدول مش موجود | `HTTP 404` (البورد مش بيتزامن) |

## محاولات على العميل (Playwright على البيلد)

٥ بايلودات XSS في عنوان المهمة والوصف والوسوم والخطوات الفرعية واسم البورد:
`<img onerror>`, `<script>`, `<svg onload>`, `javascript:` link, `iframe srcdoc`.
النتيجة: **ولا واحد اتنفذ**، وكله ظهر كنص. مفيش `dangerouslySetInnerHTML` ولا `innerHTML`
ولا `eval` في `src` كلها.

`npm audit --omit=dev`: **صفر ثغرات**.

## الثغرات والترتيب

### متوسط
1. **policy الفلوس على `public` بدل `authenticated`** (الدليل: 200 مقابل 401 لباقي الجداول).
   مش تسريب حالي لأن `auth.uid()` بترجع null، بس مش صح. الإصلاح جاهز: `0002_money_rls_authenticated.sql`.
2. **استيراد النسخة الاحتياطية بلا تحقق.** `importData` بيعمل `as Record<string, any>` ويكتب
   المصفوفات في Dexie مباشرة، وبعدها الطابور بيبعتها للسيرفر. ملف نسخة احتياطية مسموم بيقدر
   يحقن حقول وأنواع. الإصلاح: zod لكل كيان + سقف لعدد الصفوف وطول النصوص + رفض المفاتيح الغريبة.
3. **مفيش CSP ولا هيدرز أمان** (متحقق: الرد مفيهوش `content-security-policy` ولا
   `x-content-type-options` ولا `referrer-policy`)، وصفحة `docs/reset.html` بتحمّل
   `supabase-js` من `esm.sh` بدون SRI، وهي صفحة بتتعامل مع كلمة السر.
4. **الـPIN شكله أقوى من حقيقته.** SHA-256 على 4-6 أرقام، بدون KDF وبدون حد للمحاولات،
   ومش بيعمل تشفير للبيانات (قفل واجهة فقط). الإصلاح: PBKDF2 بـ100 ألف تكرار + عدّاد محاولات
   + نص واضح إنه قفل مش تشفير.

### منخفض
5. كود ميت في `auth.ts`: `hash(salt + rid())` شكله تخزين كلمة سر ومش مستخدم (التحقق على السيرفر). يتشال.
6. `pinMatches` بيقارن بـ`===` مش ثابت الوقت.
7. جدول `projects` مش موجود → البورد محلي.
8. جلسة Supabase في `localStorage` (سلوك المكتبة). خطرها مربوط بأي XSS مستقبلي.

## اللي محتاج تنفيذ خارج الكود
- تشغيل `0002_money_rls_authenticated.sql` على المشروع (بصلاحية owner).
- أي إعدادات إضافية للـstorage bucket (السياسات) من لوحة Supabase.
