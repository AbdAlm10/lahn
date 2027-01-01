<p align="center">
  <img src="docs/images/cover.webp" alt="صدى: الأغنية بتضوّي الشاشة كلها" width="100%">
</p>

<div dir="rtl">

<h2 align="center">الأغنية بتضوّي الشاشة كلها.</h2>

<p align="center">موسيقى وفيديو يوتيوب بمشغّل إلك أنت، على ويندوز والمتصفح وأندرويد.<br><b>صدى بياخد لون كل أغنية</b> وبيفرشه حواليك، وبيتحرك مع الصوت.</p>

## شوفه وهو شغّال

<p align="center"><img src="docs/images/scene.webp" alt="كل أغنية بتبدّل لون الشاشة، والكلمات بتمشي معها" width="100%"></p>

## جولة سريعة

<p align="center"><img src="docs/images/lyrics.webp" alt="غنّي معها سطر بسطر: الكلمات بتمشي مع الصوت، وبتكبس عالسطر بتروح لعنده" width="100%"></p>
<p align="center"><img src="docs/images/video.webp" alt="سينما بشاشتك: ألوان الفيديو بتطلع برّا إطاره وبتفرش الشاشة" width="100%"></p>
<p align="center"><img src="docs/images/mood.webp" alt="قلّه شو مزاجك: طرب، تركيز، نوم أو دبكة، والقائمة جاهزة" width="100%"></p>
<p align="center"><img src="docs/images/offline.webp" alt="وبلا نت كمان: نزّل الأغنية أو الفيديو لحد 4K، وشغّلهم وقت ما بدك" width="100%"></p>
<p align="center"><img src="docs/images/devices.webp" alt="على كل أجهزتك: برنامج ويندوز، نسخة بالمتصفح، وتطبيق أندرويد" width="100%"></p>
<p align="center"><img src="docs/images/local.webp" alt="كل شي على جهازك: بلا سيرفر وبلا حساب. سجلّك وتنزيلاتك عندك أنت" width="100%"></p>

## إلك أنت

| إذا كنت | صدى بيعطيك |
|---|---|
| 🎧 **عم تشتغل أو تدرس** | قوائم تركيز، واختصارات من لوحة المفاتيح |
| 🎤 **بتحب تغنّي** | الكلمات كبيرة وواضحة، وبتمشي مع الصوت |
| 🎬 **بتحب الفيديو** | مشاهدة لحد 1080p، وتنزيل لحد 4K |
| 📶 **نتك ضعيف** | وضع توفير بياخد حوالي 0.35 ميغا بالدقيقة |

## نزّله

**ويندوز:** من صفحة [التنزيل](https://github.com/AbdAlm10/lahn/releases/latest)، نزّل `Sada-Setup` وشغّله. ما بدك تثبيت؟ خود `Sada-Portable`.

<sub>إذا ويندوز نبّهك إنه ما بيعرف البرنامج: **More info** ← **Run anyway**. البرنامج لسا بلا توقيع رقمي مدفوع، وكوده كله هون.</sub>

## أو شغّله من الكود

بدك [Node.js](https://nodejs.org)، وبعدها:

<div dir="ltr">

```bash
git clone https://github.com/AbdAlm10/lahn sada
cd sada/app
npm install
cd ../desktop
npm install
npm run build
npm run app        # Windows app
npm run web        # or in the browser
```

</div>

نسخة أندرويد وباقي التفاصيل بـ[دليل المطوّر](docs/DEV.md).

## الرخصة

الكود مفتوح برخصة [MIT](LICENSE): استخدمه وعدّله وشاركه. رخص المكوّنات بـ[THIRD_PARTY.md](THIRD_PARTY.md).

<p align="center"><sub>الأغاني والأغلفة والكلمات بالصور تجريبية، ومرسومة خصيصاً لصدى. المشروع غير تابع ليوتيوب أو Google.</sub></p>

</div>
