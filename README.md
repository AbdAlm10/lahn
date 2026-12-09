# لحن

استماع ومشاهدة وتنزيل من يوتيوب: تطبيق أندرويد + نسخة ويب تُثبَّت على الآيفون.

## كيف يعمل
- `app/src/yt/yt.js`: يكلّم يوتيوب مباشرة (InnerTube). البحث عبر عميل `ANDROID_VR` (~9 KB)، والروابط عبر عميل `VISIONOS` (كل الدقات حتى 4K، بلا تشفير). نفس الملف يستعمله التطبيق والسيرفر.
- **أندرويد**: يتصل بيوتيوب من الجوال نفسه. التنزيل والدمج بـ `MediaMuxer` من أندرويد (`app/modules/lahn-native`)، والحفظ في Music/Lahn و Movies/Lahn.
- **الويب/الآيفون**: المتصفح لا يستطيع مكالمة يوتيوب، فيمرّ كل شيء عبر `server/` (ودمج الفيديو بـ ffmpeg).
- لا يُرسل أبدًا `gl=SY`: يوتيوب يرفض الطلب معه.

## التشغيل
```powershell
cd server; npm install; node index.js          # http://localhost:8080
cd app; npm install; npm run build:web          # ثم افتح http://localhost:8080
```
- مفتاح اختياري للسيرفر: `$env:KEY="..."; node index.js` ثم اكتبه في إعدادات التطبيق.
- APK: `cd app; npm run build:android` (يحتاج JDK 17 و Android SDK).

## على الآيفون
افتح عنوان السيرفر في Safari ← مشاركة ← "إضافة إلى الشاشة الرئيسية".
