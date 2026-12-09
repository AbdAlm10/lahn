import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { viaServer } from "../api";
import { settings } from "../store";
import { s, useWide } from "./parts";
import { C, R } from "./theme";

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={[s.sub, { fontSize: 13, fontWeight: "700", color: C.dim, marginBottom: 8 }]}>{title}</Text>
      <View style={{ backgroundColor: C.surface, borderRadius: 12, padding: 12, gap: 10 }}>{children}</View>
    </View>
  );
}

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} onPress={() => onChange(v)}
          style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.card, backgroundColor: value === v ? C.text : C.chip }}>
          <Text style={{ color: value === v ? C.bg : C.text, fontWeight: "600", fontSize: 13 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SettingsPage() {
  const st = settings.use();
  const wide = useWide();
  const input = { backgroundColor: C.bg, color: C.text, borderRadius: R.card, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, textAlign: "right" as const };
  return (
    <ScrollView contentContainerStyle={{ padding: wide ? 24 : 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "flex-end" }}>
      <Text style={[s.h2, { fontSize: 28 }]}>الإعدادات</Text>
      <Group title="جودة الصوت">
        <Seg value={st.audio} options={[["low", "توفير البيانات (~0.35 MB/دقيقة)"], ["high", "عالية (~1 MB/دقيقة)"]]}
          onChange={(audio) => settings.set({ ...st, audio })} />
      </Group>
      <Group title="جودة الفيديو عند المشاهدة">
        <Seg value={st.videoHeight} options={[144, 240, 360, 480, 720, 1080].map((h) => [h, `${h}p`] as [number, string])}
          onChange={(videoHeight) => settings.set({ ...st, videoHeight })} />
      </Group>
      {Platform.OS !== "web" ? (
        <Group title="السيرفر (اختياري)">
          <Text style={[s.sub, { color: C.faint }]}>اتركه فارغًا ليتصل التطبيق بيوتيوب مباشرة. ضع عنوان سيرفرك إن كان يوتيوب محجوبًا عندك.</Text>
          <TextInput style={input} value={st.server} onChangeText={(v) => settings.set({ ...st, server: v })}
            placeholder="http://..." placeholderTextColor={C.faint} autoCapitalize="none" />
        </Group>
      ) : null}
      {viaServer() ? (
        <Group title="مفتاح السيرفر">
          <TextInput style={input} value={st.key} onChangeText={(v) => settings.set({ ...st, key: v })}
            placeholder="إن وُجد" placeholderTextColor={C.faint} autoCapitalize="none" secureTextEntry />
        </Group>
      ) : null}
    </ScrollView>
  );
}
