import { useState, type ReactNode } from "react";
import { Platform, ScrollView, View } from "react-native";
import { viaServer } from "../api";
import { setLight, usePlayerValue } from "../player";
import { settings } from "../store";
import { Pill, Seg, desktop, s, useGutter, useWide } from "./parts";
import { Text, TextInput } from "./Text";
import { C, R, data } from "./theme";

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 30, gap: 10, alignItems: "flex-end" }}>
      <View>
        <Text style={[s.title, { fontSize: 16, lineHeight: 26, fontWeight: "600" }]}>{title}</Text>
        {note ? <Text style={[s.sub, { fontSize: 13.5, lineHeight: 23 }]}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const KEYS = [["مسافة", "تشغيل وإيقاف"], ["→ ←", "تقديم وترجيع 5 ثوانٍ"], ["↑ ↓", "مستوى الصوت"], ["N / P", "الأغنية التالية والسابقة"], ["L", "الكلمات"], ["V", "الفيديو"], ["F", "ملء الشاشة"], ["/", "البحث"]];

/** Alone on this device, or a shared address that may ask for a key. */
const shared = Platform.OS === "web" && location.protocol.startsWith("http") && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export function SettingsPage() {
  const st = settings.use();
  const wide = useWide();
  const g = useGutter();
  const bar = usePlayerValue((p) => !!p.track);
  const [url, setUrl] = useState("");
  const input = { width: "100%" as const, maxWidth: 420, backgroundColor: C.chip, color: C.text, borderRadius: R.card, paddingHorizontal: 14, height: 44, fontSize: 14, textAlign: "right" as const };
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: g, paddingBottom: wide && bar ? 150 : 40, maxWidth: 780, width: "100%", alignSelf: "flex-end" }}>
      <Text accessibilityRole="header" style={[s.h1, { marginTop: 6 }]}>الإعدادات</Text>
      <Group title="الإضاءة السينمائية" note="لون الأغنية أو الفيديو بينعكس على كل الشاشة.">
        <Seg value={st.light} options={[["live", "تتفاعل مع الصوت"], ["calm", "هادئة"], ["off", "بدون"]]} onChange={setLight} />
      </Group>
      <Group title="جودة الصوت" note={st.audio === "low" ? "حوالي 0.35 MB بالدقيقة." : "حوالي 1 MB بالدقيقة."}>
        <Seg value={st.audio} options={[["low", "توفير البيانات"], ["high", "عالية"]]} onChange={(audio) => settings.set({ ...st, audio })} />
      </Group>
      <Group title="جودة الفيديو عند المشاهدة">
        <Seg value={st.videoHeight} options={[144, 240, 360, 480, 720, 1080].map((h) => [h, `${h}p`] as [number, string])}
          onChange={(videoHeight) => settings.set({ ...st, videoHeight })} />
      </Group>
      {desktop ? (
        <Group title="صدى بالمتصفح" note={url ? `مفتوح على ${url} طالما البرنامج شغّال. للمتصفح سجلّه الخاص.` : "نفس صدى داخل متصفحك، على هذا الجهاز فقط."}>
          <Pill icon="browser" label="افتح بالمتصفح" onPress={() => (window as any).sadaDesktop.openInBrowser().then(setUrl)} />
        </Group>
      ) : null}
      {Platform.OS !== "web" ? (
        <Group title="عنوان صدى مشترك (اختياري)" note="اتركه فارغًا ليتصل التطبيق بيوتيوب مباشرة.">
          <TextInput style={input} value={st.server} onChangeText={(server) => settings.set({ ...st, server })}
            placeholder="http://..." placeholderTextColor={C.faint} autoCapitalize="none" />
        </Group>
      ) : null}
      {shared || (Platform.OS !== "web" && viaServer()) ? (
        <Group title="المفتاح">
          <View {...data("field")} style={{ width: "100%", maxWidth: 420, borderRadius: R.card }}>
            <TextInput style={input} value={st.key} onChangeText={(key) => settings.set({ ...st, key })}
              placeholder="إن وُجد" placeholderTextColor={C.faint} autoCapitalize="none" secureTextEntry />
          </View>
        </Group>
      ) : null}
      {Platform.OS === "web" && wide ? (
        <Group title="اختصارات لوحة المفاتيح">
          <View style={{ width: "100%", maxWidth: 420 }}>
            {KEYS.map(([k, what]) => (
              <View key={k} style={{ flexDirection: "row-reverse", alignItems: "center", paddingVertical: 7, borderBottomWidth: 1, borderColor: C.line }}>
                <Text style={{ color: C.text, fontWeight: "600", fontSize: 13.5, width: 90, textAlign: "right" }}>{k}</Text>
                <Text style={[s.sub, { fontSize: 13.5 }]}>{what}</Text>
              </View>
            ))}
          </View>
        </Group>
      ) : null}
    </ScrollView>
  );
}
