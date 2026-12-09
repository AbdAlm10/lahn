import { useEffect, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { thumb } from "./src/api";
import { usePlayer } from "./src/player";
import type { Track } from "./src/store";
import { back, canBack, canForward, forward, go, section, useRoute, type Route } from "./src/ui/nav";
import { Pages, setMoreHandler } from "./src/ui/pages";
import { Hover, IconBtn, useWide } from "./src/ui/parts";
import { NowPlaying, PlayerBar } from "./src/ui/Player";
import SongMenu from "./src/ui/SongMenu";
import Icon, { type IconName } from "./src/ui/Icon";
import { C } from "./src/ui/theme";

const NAV: { page: Route["page"]; label: string; icon: IconName }[] = [
  { page: "home", label: "الرئيسية", icon: "home" },
  { page: "explore", label: "استكشاف", icon: "explore" },
  { page: "library", label: "المكتبة", icon: "library" },
];

function Logo() {
  return (
    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
        <Icon name="note" size={17} color="#fff" />
      </View>
      <Text style={{ color: C.text, fontSize: 21, fontWeight: "800" }}>لحن</Text>
    </View>
  );
}

function SearchBox({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const r = useRoute();
  const [q, setQ] = useState(r.page === "search" ? r.q : "");
  useEffect(() => {
    if (r.page === "search") setQ(r.q);
  }, [r]);
  return (
    <View style={st.search}>
      <Icon name="search" size={20} color={C.dim} />
      <TextInput
        value={q}
        onChangeText={setQ}
        autoFocus={autoFocus}
        onSubmitEditing={() => {
          if (q.trim()) go({ page: "search", q: q.trim() });
          onDone?.();
        }}
        placeholder="ابحث عن أغانٍ وفنانين وقوائم تشغيل"
        placeholderTextColor={C.faint}
        returnKeyType="search"
        style={st.searchInput}
      />
      {q ? <Pressable onPress={() => setQ("")} hitSlop={8}><Icon name="close" size={18} color={C.dim} /></Pressable> : null}
    </View>
  );
}

function Sidebar() {
  const r = useRoute();
  return (
    <View style={st.sidebar}>
      <View style={{ paddingHorizontal: 14, paddingVertical: 14 }}><Logo /></View>
      {NAV.map((n) => (
        <Hover key={n.page} onPress={() => section({ page: n.page } as Route)}
          style={[st.navItem, r.page === n.page && { backgroundColor: "rgba(255,255,255,0.1)" }]}>
          <Icon name={n.icon} size={21} color={r.page === n.page ? C.text : C.dim} />
          <Text style={[st.navText, r.page === n.page && { color: C.text }]}>{n.label}</Text>
        </Hover>
      ))}
      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12, marginHorizontal: 8 }} />
      <Hover onPress={() => go({ page: "library", tab: "liked" })} style={st.navItem}>
        <Icon name="heart" size={20} color={C.dim} /><Text style={st.navText}>أغاني أعجبتني</Text>
      </Hover>
      <Hover onPress={() => go({ page: "library", tab: "downloads" })} style={st.navItem}>
        <Icon name="download" size={20} color={C.dim} /><Text style={st.navText}>التنزيلات</Text>
      </Hover>
      <View style={{ flex: 1 }} />
      <Hover onPress={() => section({ page: "settings" })} style={[st.navItem, r.page === "settings" && { backgroundColor: "rgba(255,255,255,0.1)" }]}>
        <Icon name="settings" size={20} color={C.dim} /><Text style={st.navText}>الإعدادات</Text>
      </Hover>
    </View>
  );
}

function BottomNav() {
  const r = useRoute();
  return (
    <View style={st.bottom}>
      {NAV.map((n) => (
        <Pressable key={n.page} onPress={() => section({ page: n.page } as Route)} style={{ alignItems: "center", flex: 1, paddingVertical: 6 }}>
          <Icon name={n.icon} size={24} color={r.page === n.page ? C.text : C.faint} />
          <Text style={{ color: r.page === n.page ? C.text : C.faint, fontSize: 11, marginTop: 2 }}>{n.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The current cover, blurred and faint, tints the whole app (ytm-rs's animated background, still). */
function Backdrop() {
  const t = usePlayer().track;
  if (!t) return null;
  return (
    <>
      <Image source={{ uri: thumb(t.id, "small") }} blurRadius={Platform.OS === "web" ? 80 : 30}
        style={[StyleSheet.absoluteFill, { opacity: 0.32, transform: [{ scale: 1.5 }] }]} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(12,10,14,0.45)" }]} />
    </>
  );
}

export default function App() {
  const wide = useWide();
  const r = useRoute();
  const [menu, setMenu] = useState<Track | null>(null);
  const [searching, setSearching] = useState(false);
  useEffect(() => setMoreHandler(setMenu), []);

  return (
    <View style={st.root}>
      <StatusBar style="light" />
      <Backdrop />
      <View style={{ flex: 1, flexDirection: "row-reverse" }}>
        {wide ? <Sidebar /> : null}
        <View style={{ flex: 1 }}>
          {wide ? (
            <View style={st.top}>
              <View style={{ flexDirection: "row-reverse" }}>
                <IconBtn name="right" color={canBack() ? C.text : C.faint} onPress={back} />
                <IconBtn name="left" color={canForward() ? C.text : C.faint} onPress={forward} />
              </View>
              <View style={{ width: 520, maxWidth: "60%" }}><SearchBox /></View>
              <View style={{ flex: 1 }} />
              <IconBtn name="person" color={C.dim} onPress={() => go({ page: "library", tab: "history" })} />
            </View>
          ) : (
            <View style={[st.top, { paddingTop: Platform.OS === "android" ? 38 : 10 }]}>
              {searching || r.page === "search" ? (
                <>
                  <IconBtn name="right" onPress={() => { setSearching(false); if (r.page === "search") back(); }} />
                  <View style={{ flex: 1 }}><SearchBox autoFocus={searching} onDone={() => setSearching(false)} /></View>
                </>
              ) : (
                <>
                  {canBack() && r.page !== "home" ? <IconBtn name="right" onPress={back} /> : null}
                  <Logo />
                  <View style={{ flex: 1 }} />
                  <IconBtn name="search" onPress={() => setSearching(true)} />
                  <IconBtn name="settings" color={C.dim} onPress={() => section({ page: "settings" })} />
                </>
              )}
            </View>
          )}
          <View style={{ flex: 1 }}><Pages /></View>
        </View>
      </View>
      <PlayerBar />
      {!wide ? <BottomNav /> : null}
      <NowPlaying />
      {menu ? <SongMenu track={menu} onClose={() => setMenu(null)} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, overflow: "hidden" },
  sidebar: { width: 230, paddingHorizontal: 10, paddingBottom: 14, borderLeftWidth: 1, borderColor: C.line, backgroundColor: "rgba(0,0,0,0.18)" },
  navItem: { flexDirection: "row-reverse", alignItems: "center", gap: 14, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, marginVertical: 1 },
  navText: { color: C.dim, fontSize: 14, fontWeight: "600" },
  top: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  search: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 10, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, color: C.text, fontSize: 14, textAlign: "right", outlineStyle: "none" as any, height: 42 },
  bottom: { flexDirection: "row-reverse", backgroundColor: C.bg, borderTopWidth: 1, borderColor: C.line, paddingBottom: Platform.OS === "web" ? 4 : 14 },
});
