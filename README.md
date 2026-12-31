<p align="center">
  <img src="docs/images/cover.webp" alt="صدى: المشغّل مع الكلمات والإضاءة السينمائية" width="100%">
</p>

<div dir="rtl">

# صدى

مشغّل موسيقى وفيديو من يوتيوب، **بيشتغل كله على جهازك وبلا سيرفر**: برنامج ويندوز، ونسخة بالمتصفح، وتطبيق أندرويد.

<p align="center"><img src="docs/images/home.webp" alt="الشاشة الرئيسية" width="100%"></p>

## شو بيعمل

- إضاءة سينمائية: لون الأغنية أو الفيديو بينعكس على كل الشاشة وبيتحرك مع الصوت.
- بحث واستماع ومشاهدة، وكلمات متزامنة.
- تنزيل الصوت والفيديو (لحد 4K) على مجلد `Downloads/صدى` وتشغيلهم بلا إنترنت.
- قوائم جاهزة: طرب، تركيز، نوم، ودبكة.
- اختصارات لوحة مفاتيح (موجودة بالإعدادات).

## التشغيل

<div dir="ltr">

```bash
npm --prefix app install
npm --prefix desktop install
cd desktop
npm run build      # once, and after every change in app/
npm run web        # in the browser: http://localhost:4747
npm run app        # the Windows app
npm run dist       # desktop/dist: installer + portable exe
```

</div>

- **ويندوز:** `Sada-Setup` بيتثبّت، و`Sada-Portable` بيشتغل بلا تثبيت.
- **بالمتصفح بلا أوامر:** من البرنامج نفسه: الإعدادات ← افتح بالمتصفح.
- **أندرويد:** `npm run build:android` جوّا `app` (بدو JDK 17 و Android SDK).

## كيف شغّال

صفحة الويب لحالها ما بتقدر تحكي مع يوتيوب (المتصفح بيمنعها)، فمعها محرّك صغير على نفس الجهاز:

- `app/`: الواجهة (Expo) وملف الاتصال بيوتيوب `src/yt/yt.js`.
- `desktop/engine.js`: المحرّك. برنامج ويندوز بيشغّله جواته بلا أي منفذ، و`web.js` بيقدّمه للمتصفح على `localhost` فقط وبيرفض أي موقع تاني.

الخطوط: Readex Pro و Reem Kufi (رخصة OFL). الأيقونات: Phosphor (MIT). الدمج: ffmpeg (GPL).

</div>
