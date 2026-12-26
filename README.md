# افحصها (Efa7saha)

أداة عربية بتفحص لينك أو رسالة أو عنوان متجر وتقول: **نصب** / **مشبوه** / **مش قادر أحكم**، مع الأسباب، وخطوات عملية.

مفيش حساب، مفيش سيرفر، مفيش تتبع. كل حاجة بتشتغل في المتصفح.

---

## التشغيل محلياً

```bash
cd efa7saha
python3 -m http.server 8787
# افتح http://localhost:8787
```

لازم يفتح من سيرفر (مش `file://`) عشان الملفات تتحمل من نفس الأصل.

## النشر على GitHub Pages

1. ارفع المجلد زي ما هو على الريبو (الفرع `main`).
2. Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`.
3. الموقع بيشتغل من غير أي build. المسار `/#q=...` بيشتغل على طول.
4. الـ GitHub Action (`.github/workflows/refresh-feeds.yml`) بيحدّث القوائم كل ساعة ويـcommit في نفس الفرع، فالصفحة بتاخد التحديث من غير نشر جديد.

## تحديث القوائم يدوياً

```bash
node scripts/build-feeds.mjs
```

السكربت بيكتب `data/meta.json` و`data/openphish.json` و`data/domains/*.txt`.
لو مصدر فشل، السكربت **مش بيمسح** البيانات القديمة، وبيسجل الفشل في `meta.json` والصفحة بتقول إن الفحص ده مشتغلش.

---

## المصادر (اتأكدت منها يوم 26 ديسمبر 2026)

| المصدر | الرابط | بيرجع إيه بالظبط | الحالة |
|---|---|---|---|
| OpenPhish public feed | `https://openphish.com/feed.txt` | 302 إلى `https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt`؛ نص عادي، سطر لكل رابط نصب كامل. **295 رابط، 254 دومين، ~16KB** وقت الفحص. | شغال، من غير مفتاح |
| Phishing Army blocklist | `https://phishing.army/download/phishing_army_blocklist_extended.txt` | نص عادي، سطر لكل دومين نصب (فيه دومينات فرعية كاملة). **145,992 دومين فريد، ~3.2MB**. | شغال، من غير مفتاح |
| URLhaus (abuse.ch) | `https://urlhaus.abuse.ch/downloads/text/` و`csv_recent/` | **410 Gone**. الرد نفسه بيقول: من 21 أكتوبر 2026 تصدير الملفات محتاج Auth-Key من `https://auth.abuse.ch/`. | **مش مستخدم** (مش مجاني من غير مفتاح) |
| RDAP bootstrap | `https://rdap.org/domain/<domain>` | 302 إلى سجل النطاق الرسمي (`rdap.verisign.com` لـ .com/.net، `rdap.zdnsgtld.com` لـ .top، إلخ)، وبيرجع JSON فيه `events[].eventAction=registration` و`entities[roles=registrar]`. `Access-Control-Allow-Origin: *`. | شغال، من غير مفتاح |
| RDAP مباشر (.com/.net) | `https://rdap.verisign.com/com/v1/domain/<domain>` | نفس الـ JSON. CORS مفتوح. | مستخدم كاحتياطي لو rdap.org رفض |
| RDAP .org | `https://rdap.publicinterestregistry.org/rdap/domain/<domain>` | JSON، CORS مفتوح. | مش مستخدم (rdap.org بيغطيه) |

قيود اتأكدت منها بالتجربة:
- **`rdap.org` بيرجع 429 (Cloudflare 1015) لو اتبعتله طلبات كتير ورا بعض من نفس الـ IP.** عشان كده فيه احتياطي مباشر لـ .com/.net، والفحص بيعتبر الرفض "مشتغلش" مش "سليم".
- **الدومينات المصرية `.eg` و`.com.eg` مش ليها RDAP.** الرد: `{"errorCode":404,"title":"No RDAP service is available for this resource"}`. الأداة بتقول ده صريح بدل ما تخمّن.
- الدومين اللي مش مسجل بيرجع 404 من سجل الامتداد، والأداة بتفرّق بين الحالتين.

---

## قواعد الحكم

- النتيجة واحدة من تلاتة: **نصب** / **مشبوه** / **ملقيتش علامة خطر**. وفيه حالة رابعة اسمها **مش قادر أحكم** بتظهر بس لما فحص مايشتغلش أو المدخلات مش مفهومة. مفيش "سليم" ومفيش نسبة ثقة.
- أي فحص بيرجع "خطر" ← نصب. أي "تحذير" ← مشبوه. غير كده ← ملقيتش علامة خطر.
- كل سبب معروض جنبه: اسم الفحص، اللي لقاه، **وبيثبت إيه**، والمصدر.
- الفحص اللي مش بيشتغل بيتعرض كـ"مشتغلش" وبيخلي الحكم "مش قادر أحكم" حتى لو الباقي نضيف.
- "ملقيتش علامة خطر" مش شهادة أمان: جنبها دايماً "ده مش معناه إنه آمن".
- مفيش أرقام مخترعة، مفيش "98%".

## اللي مش قادر يكتشفه

- عمر الدومين للمواقع المصرية (`.eg`, `.com.eg`) — مفيش RDAP.
- موقع جديد نضيف الشكل ومش في أي قائمة — ممكن يكون نصب ومش هنعرف.
- موقع قديم ومحترم اتخترق — عمر الدومين مش هيكشف ده.
- سلسلة التحويلات كاملة (المتصفح مش بيسمح) — بنكشف الاختصارات ومعاملات التحويل بس.
- الصور والرسائل الصوتية (بنفحص نص بس).
- محتوى الموقع نفسه (إحنا مش بنفتحه).

---

## هيكل الملفات

```
index.html                     الصفحة (RTL، عربي)
assets/app.css                 التنسيق (خطوط النظام، من غير خطوط خارجية)
assets/app.js                  كل الفحص (تحليل، براندات، قوائم، RDAP، حكم، عرض)
data/meta.json                 حالة المصادر وآخر تحديث
data/openphish.json            روابط + دومينات OpenPhish
data/domains/<00..ff>.txt      256 شظية من Phishing Army (الشظية اللي بتتحمل ~12KB)
scripts/build-feeds.mjs        بيجيب القوائم ويكتب الملفات
.github/workflows/refresh-feeds.yml   تحديث كل ساعة + commit
sw.js                          كاش عشان يشتغل على نت ضعيف
manifest.webmanifest
```

**حجم التحميل الأول:** ~82KB (HTML+CSS+JS+meta+openphish)، وبعد كده شظية ~12KB لكل فحص.
