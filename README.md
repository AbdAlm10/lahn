<p align="center">
  <img src="docs/images/cover.webp" alt="لحن: اسمع وشوف ونزّل من يوتيوب" width="100%">
</p>

<div dir="rtl">

**مشغّل موسيقى وفيديو من يوتيوب:** تطبيق أندرويد، ونسخة ويب بتنحط على شاشة الآيفون.

<p align="center"><img src="docs/images/home.webp" alt="الشاشة الرئيسية" width="36%"></p>

## شو بيعمل

- بحث واستماع ومشاهدة لحد 4K.
- تنزيل الصوت والفيديو على جهازك.
- قوائم جاهزة: طرب، تركيز، نوم، ودبكة.

## التشغيل

<div dir="ltr">

```bash
cd app
npm install
npm run build:web
cd ../server
npm install
node index.js      # http://localhost:8080
```

</div>

- **على الآيفون:** افتح عنوان السيرفر بـ Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية.
- **لأندرويد:** `npm run build:android` جوّا `app` (بدو JDK 17 و Android SDK).
- **بدك مفتاح للسيرفر؟** شغّله مع `KEY` واكتبه بإعدادات التطبيق.

## كيف شغّال

الاتصال بيوتيوب بملف `app/src/yt/yt.js`. على أندرويد بيصير من الجوال مباشرة، وعلى الويب بيمر على `server/`.

</div>
