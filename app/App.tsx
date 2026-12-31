import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { getPlayer, next, prev, seek, setExpanded, setPanel, setVideo, setVolume, toggle, usePlayerValue } from "./src/player";
import { history, settings, type Track } from "./src/store";
import { Ambient } from "./src/ui/Ambient";
import { toggleFull } from "./src/ui/full";
import { setArt } from "./src/ui/light";
import { back, canBack, canForward, forward, go, section, useRoute, type Route } from "./src/ui/nav";
import { Pages, setMoreHandler } from "./src/ui/pages";
import { Hover, IconBtn, desktop, isWeb, useWide } from "./src/ui/parts";
import { BAR, NowPlaying, PlayerBar } from "./src/ui/Player";
import SongMenu from "./src/ui/SongMenu";
import Icon, { type IconName } from "./src/ui/Icon";
import { Text, TextInput } from "./src/ui/Text";
import { C, F, R, css, data, glass } from "./src/ui/theme";

const NAV: { page: Route["page"]; label: string; icon: IconName }[] = [
  { page: "home", label: "الرئيسية", icon: "home" },
  { page: "explore", label: "استكشاف", icon: "explore" },
  { page: "library", label: "المكتبة", icon: "library" },
];

/** A sound and its two echoes, going left like the script. */
function Mark({ size = 30 }: { size?: number }) {
  const bar = (h: number, o: number) => <View style={{ width: size * 0.17, height: size * h, borderRadius: size, backgroundColor: C.accent, opacity: o }} />;
  return <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: size * 0.12 }}>{bar(0.92, 1)}{bar(0.6, 0.62)}{bar(0.32, 0.34)}</View>;
}

function Logo() {
  return (
    <View accessibilityLabel="صدى" style={{ flexDirection: "row-reverse", alignItems: "center", gap: 11 }}>
      <Mark size={26} />
      <Text style={{ color: C.text, fontSize: 29, lineHeight: 42, fontWeight: "600", fontFamily: F.name }}>صدى</Text>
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
    <View {...data("glass", "field", "nodrag")} style={[glass, st.search]}>
      <Icon name="search" size={18} color={C.dim} />
      <TextInput
        nativeID="search"
        value={q}
        onChangeText={setQ}
        autoFocus={autoFocus}
        onSubmitEditing={() => {
          if (q.trim()) go({ page: "search", q: q.trim() });
          onDone?.();
        }}
        placeholder="أغنية، فنان، أو قائمة تشغيل"
        placeholderTextColor={C.dim}
        accessibilityLabel="بحث"
        returnKeyType="search"
        style={st.searchInput}
      />
      {q ? <IconBtn name="close" label="مسح البحث" size={14} color={C.dim} style={{ marginLeft: -8 }} onPress={() => setQ("")} /> : null}
    </View>
  );
}

function NavItem({ icon, label, on, onPress }: { icon: IconName; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Hover onPress={onPress} style={[st.navItem, on && { backgroundColor: C.chip }]}>
      <Icon name={icon} size={20} color={on ? C.accent : C.dim} />
      <Text style={{ color: on ? C.text : C.dim, fontSize: 14.5, fontWeight: on ? "600" : "500" }}>{label}</Text>
    </Hover>
  );
}

function Sidebar() {
  const r = useRoute();
  const bar = usePlayerValue((p) => !!p.track);
  const tab = r.page === "library" ? r.tab ?? "history" : "";
  return (
    <View {...data("glass")} style={[glass, st.sidebar, { marginTop: desktop ? 48 : 14, marginBottom: bar ? BAR : 14 }]}>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 16 }}><Logo /></View>
      <NavItem icon="home" label="الرئيسية" on={r.page === "home"} onPress={() => section({ page: "home" })} />
      <NavItem icon="explore" label="استكشاف" on={r.page === "explore" || r.page === "mood"} onPress={() => section({ page: "explore" })} />
      <View style={{ height: 20 }} />
      <NavItem icon="history" label="السجل" on={tab === "history"} onPress={() => go({ page: "library", tab: "history" })} />
      <NavItem icon="heart" label="أغاني أعجبتني" on={tab === "liked"} onPress={() => go({ page: "library", tab: "liked" })} />
      <NavItem icon="download" label="التنزيلات" on={tab === "downloads"} onPress={() => go({ page: "library", tab: "downloads" })} />
      <View style={{ flex: 1 }} />
      <NavItem icon="settings" label="الإعدادات" on={r.page === "settings"} onPress={() => section({ page: "settings" })} />
    </View>
  );
}

function BottomNav() {
  const r = useRoute();
  return (
    <View style={st.bottom}>
      {NAV.map((n) => {
        const on = r.page === n.page;
        return (
          <Pressable key={n.page} accessibilityRole="button" {...data("press")} onPress={() => section({ page: n.page } as Route)} style={{ alignItems: "center", flex: 1, paddingVertical: 8 }}>
            <Icon name={n.icon} size={23} color={on ? C.accent : C.faint} />
            <Text style={{ color: on ? C.text : C.faint, fontSize: 11.5, fontWeight: "500", marginTop: 4 }}>{n.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Keyboard on computers. Space always means play/pause, wherever the focus is. */
function useKeys(menuOpen: boolean) {
  useEffect(() => {
    if (!isWeb) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || menuOpen) return;
      if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) {
        if (e.key === "Escape") el.blur();
        return;
      }
      const p = getPlayer();
      const open = (what: "lyrics") => setExpanded(true, what);
      const run: Record<string, () => void> = {
        Space: toggle,
        ArrowRight: () => seek(p.position + 5),
        ArrowLeft: () => seek(p.position - 5),
        ArrowUp: () => setVolume(settings.get().volume + 0.05),
        ArrowDown: () => setVolume(settings.get().volume - 0.05),
        KeyN: () => next(),
        KeyP: prev,
        KeyL: () => (p.expanded ? setPanel(p.panel === "lyrics" ? "none" : "lyrics") : open("lyrics")),
        KeyV: () => { if (p.local) return; setVideo(!p.video); if (!p.video) setExpanded(true, "none"); },
        KeyF: toggleFull,
        Slash: () => {
          const focus = () => document.getElementById("search")?.focus();
          if (!p.expanded) return focus();
          setExpanded(false);
          setTimeout(focus, 60); // hidden until the player has closed
        },
        Escape: () => p.expanded && !document.fullscreenElement && setExpanded(false),
      };
      const f = run[e.code];
      if (!f || (el.getAttribute("role") === "slider" && /^Arrow(Left|Right)$/.test(e.key))) return;
      if (!p.track && !["Slash", "KeyF"].includes(e.code)) return;
      e.preventDefault();
      e.stopPropagation();
      f();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [menuOpen]);
}

export default function App() {
  const wide = useWide();
  const r = useRoute();
  const [menu, setMenu] = useState<Track | null>(null);
  const [searching, setSearching] = useState(false);
  const track = usePlayerValue((p) => p.track);
  const expanded = usePlayerValue((p) => p.expanded) && !!track;
  useEffect(() => setMoreHandler(setMenu), []);
  useKeys(!!menu);
  useEffect(() => {
    if (track) setArt(track.id);
    else history.ready.then(() => !getPlayer().track && setArt(history.get()[0]?.id ?? ""));
    if (isWeb) document.title = track ? `${track.title} • صدى` : "صدى";
  }, [track?.id]);

  return (
    <View style={st.root}>
      <StatusBar style="light" />
      <Ambient strong={expanded} />
      {/* Opening the player only dims this away; the light behind stays. */}
      <View style={[{ flex: 1 }, expanded && { opacity: 0 }, css({ transition: "opacity .25s ease-out, visibility .25s", visibility: expanded ? "hidden" : "visible" })]} pointerEvents={expanded ? "none" : "auto"}>
        <View style={{ flex: 1, flexDirection: "row-reverse" }}>
          {wide ? <Sidebar /> : null}
          <View style={{ flex: 1 }}>
            {wide ? (
              <View {...data("drag")} style={[st.top, { paddingHorizontal: 28, paddingTop: 14 }]}>
                <View style={{ flexDirection: "row-reverse" }}>
                  <IconBtn name="right" label="رجوع" size={18} color={canBack() ? C.text : C.faint} onPress={back} />
                  <IconBtn name="left" label="للأمام" size={18} color={canForward() ? C.text : C.faint} onPress={forward} />
                </View>
                <View style={{ width: 460, maxWidth: "62%" }}><SearchBox /></View>
              </View>
            ) : (
              <View {...data("drag")} style={[st.top, { paddingTop: Platform.OS === "android" ? 38 : desktop ? 48 : 10 }]}>
                {searching || r.page === "search" ? (
                  <>
                    <IconBtn name="right" label="رجوع" onPress={() => { setSearching(false); if (r.page === "search") back(); }} />
                    <View style={{ flex: 1 }}><SearchBox autoFocus={searching} onDone={() => setSearching(false)} /></View>
                  </>
                ) : (
                  <>
                    {canBack() && r.page !== "home" ? <IconBtn name="right" label="رجوع" onPress={back} /> : null}
                    <Logo />
                    <View style={{ flex: 1 }} />
                    <IconBtn name="search" label="بحث" onPress={() => setSearching(true)} />
                    <IconBtn name="settings" label="الإعدادات" color={C.dim} onPress={() => section({ page: "settings" })} />
                  </>
                )}
              </View>
            )}
            <View style={{ flex: 1 }}><Pages /></View>
          </View>
        </View>
        {!wide ? <><PlayerBar /><BottomNav /></> : null}
      </View>
      <NowPlaying />
      {wide ? <PlayerBar /> : null}
      {menu ? <SongMenu track={menu} onClose={() => setMenu(null)} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, overflow: "hidden" },
  sidebar: { width: 226, marginRight: 14, borderRadius: R.panel, padding: 10 },
  navItem: { flexDirection: "row-reverse", alignItems: "center", gap: 14, paddingHorizontal: 14, height: 44, borderRadius: R.card, marginVertical: 1 },
  top: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  search: { flexDirection: "row-reverse", alignItems: "center", gap: 11, borderRadius: R.pill, paddingHorizontal: 17, height: 44 },
  searchInput: { flex: 1, color: C.text, fontSize: 14.5, textAlign: "right", outlineStyle: "none" as any, height: 42, minWidth: 0 },
  bottom: { flexDirection: "row-reverse", borderTopWidth: 1, borderColor: C.line, paddingBottom: Platform.OS === "web" ? 4 : 14 },
});
