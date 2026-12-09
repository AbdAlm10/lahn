import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { playlist, radio, searchCached, searchPlaylists, type Playlist } from "../api";
import { play } from "../player";
import { downloads, history, liked, type Track } from "../store";
import { useTasks } from "../downloader";
import SignIn from "../SignIn";
import { go, useRoute } from "./nav";
import { Art, Card, Chip, Empty, Hover, PlaylistCard, QuickPicks, Shelf, SongRow, s, useWide } from "./parts";
import Icon from "./Icon";
import { C, R } from "./theme";

/** Moods (ytm-rs's chips). YouTube Music's own mood pages are closed in Syria, so each
 *  one is a search on regular YouTube. */
export const MOODS: { label: string; q: string }[] = [
  { label: "طاقة", q: "أغاني حماسية" },
  { label: "استرخاء", q: "موسيقى هادئة" },
  { label: "تمارين", q: "workout music" },
  { label: "رومانسي", q: "أغاني رومانسية" },
  { label: "حزين", q: "أغاني حزينة" },
  { label: "حفلات", q: "أغاني حفلات" },
  { label: "تركيز", q: "موسيقى للدراسة والتركيز" },
  { label: "نوم", q: "موسيقى للنوم" },
  { label: "طرب", q: "طرب أصيل" },
  { label: "دبكة", q: "دبكات" },
];

const SHELVES = [
  { strap: "كلاسيكيات من كل جيل", title: "روائع الطرب", q: "روائع الطرب العربي" },
  { strap: "الأكثر استماعًا", title: "أغاني عربية جديدة", q: "أغاني عربية جديدة" },
  { strap: "للأوقات الهادئة", title: "أجواء هادئة", q: "موسيقى هادئة عربية" },
];

function useLoad<T>(f: () => Promise<T>, deps: any[]) {
  const [v, setV] = useState<T | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setV(null);
    setErr("");
    f().then((x) => live && setV(x)).catch((e) => live && setErr(e?.message || "تعذر التحميل"));
    return () => {
      live = false;
    };
  }, deps);
  return { v, err };
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function Chips({ active }: { active?: string }) {
  const wide = useWide();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: wide ? 24 : 16, paddingTop: 6, flexDirection: "row-reverse", flexGrow: 1 }}>
      {MOODS.map((m) => (
        <Chip key={m.label} label={m.label} on={active === m.label} onPress={() => go({ page: "mood", title: m.label, q: m.q })} />
      ))}
    </ScrollView>
  );
}

function PlaylistShelf({ strap, title, q }: { strap?: string; title: string; q: string }) {
  const { v } = useLoad(() => searchPlaylists(q), [q]);
  if (!v?.length) return null;
  return (
    <Shelf title={title} strap={strap}>
      {v.slice(0, 10).map((p) => <PlaylistCard key={p.id} p={p} />)}
    </Shelf>
  );
}

export function Home() {
  const h = history.use();
  const seed = h[0];
  const { v: picks } = useLoad(() => (seed ? radio(seed.id) : searchCached("أغاني عربية")), [seed?.id ?? ""]);
  return (
    <Page>
      <Chips />
      {picks ? <QuickPicks tracks={picks.slice(0, 16)} /> : <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />}
      {h.length > 2 ? (
        <Shelf title="استمع مرة أخرى">
          {h.slice(0, 12).map((t) => <Card key={t.id} id={t.id} title={t.title} sub={t.author} size={150} onPress={() => play(t, h)} />)}
        </Shelf>
      ) : null}
      {SHELVES.map((x) => <PlaylistShelf key={x.q} {...x} />)}
    </Page>
  );
}

export function Explore() {
  const wide = useWide();
  return (
    <Page>
      <Text style={[s.h2, { paddingHorizontal: wide ? 24 : 16, marginTop: 14 }]}>المزاج والأنواع</Text>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 10, padding: wide ? 24 : 16 }}>
        {MOODS.map((m, i) => (
          <Hover key={m.label} onPress={() => go({ page: "mood", title: m.label, q: m.q })}
            style={{ width: wide ? 180 : "47%", paddingVertical: 16, paddingHorizontal: 14, borderRadius: R.card, backgroundColor: C.surface, borderRightWidth: 5, borderRightColor: `hsl(${(i * 37) % 360},70%,55%)` }}>
            <Text style={[s.title, { fontSize: 15 }]}>{m.label}</Text>
          </Hover>
        ))}
      </View>
      <PlaylistShelf title="أشهر قوائم التشغيل" q="top arabic songs playlist" />
    </Page>
  );
}

export function SearchPage({ q }: { q: string }) {
  const wide = useWide();
  const { v: songs, err } = useLoad(() => searchCached(q), [q]);
  const { v: lists } = useLoad(() => searchPlaylists(q), [q]);
  const top = songs?.[0];
  return (
    <Page>
      {err ? <Empty text={err} /> : !songs ? <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} /> : !songs.length ? <Empty text="لا نتائج" /> : (
        <View style={{ flexDirection: wide ? "row-reverse" : "column", gap: 24, paddingHorizontal: wide ? 24 : 12, marginTop: 14 }}>
          {top ? (
            <View style={{ width: wide ? 330 : "100%" }}>
              <Text style={[s.h2, { marginBottom: 12 }]}>النتيجة الأولى</Text>
              <Pressable onPress={() => play(top)} style={{ backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 12, padding: 16 }}>
                <Art id={top.id} size={96} round={8} />
                <Text style={[s.title, { fontSize: 22, fontWeight: "800", marginTop: 14 }]}>{top.title}</Text>
                <Text style={[s.sub, { fontSize: 13 }]}>{top.author}</Text>
                <View style={{ position: "absolute", left: 16, bottom: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: C.text, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="play" color={C.bg} size={26} />
                </View>
              </Pressable>
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={[s.h2, { marginBottom: 8 }]}>الأغاني</Text>
            {songs.slice(1, wide ? 8 : 6).map((t) => <SongRow key={t.id} t={t} list={songs} onMore={moreHandler} />)}
          </View>
        </View>
      )}
      {lists?.length ? (
        <Shelf title="قوائم التشغيل">{lists.slice(0, 12).map((p) => <PlaylistCard key={p.id} p={p} />)}</Shelf>
      ) : null}
      {songs && songs.length > 8 ? (
        <View style={{ paddingHorizontal: wide ? 24 : 12, marginTop: 26 }}>
          <Text style={[s.h2, { marginBottom: 8 }]}>المزيد</Text>
          {songs.slice(wide ? 8 : 6).map((t) => <SongRow key={t.id} t={t} list={songs} onMore={moreHandler} />)}
        </View>
      ) : null}
    </Page>
  );
}

export function MoodPage({ title, q }: { title: string; q: string }) {
  const { v: songs } = useLoad(() => searchCached(q), [q]);
  return (
    <Page>
      <Chips active={title} />
      {songs ? <QuickPicks tracks={songs} title={title} /> : <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />}
      <PlaylistShelf title="قوائم تشغيل" q={q} />
    </Page>
  );
}

export function PlaylistPage({ id }: { id: string }) {
  const wide = useWide();
  const { v, err } = useLoad(() => playlist(id), [id]);
  if (err) return <Empty text={err} />;
  if (!v) return <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />;
  const cover = v.tracks[0]?.id;
  const total = v.tracks.reduce((a, t) => a + t.duration, 0);
  return (
    <Page>
      <View style={{ flexDirection: wide ? "row-reverse" : "column", alignItems: wide ? "flex-end" : "center", gap: 24, padding: wide ? 24 : 16 }}>
        {cover ? <Art id={cover} size={wide ? 240 : 220} round={10} big /> : null}
        <View style={{ flex: wide ? 1 : undefined, alignItems: wide ? "flex-end" : "center" }}>
          <Text style={[s.h2, { fontSize: wide ? 34 : 24, textAlign: wide ? "right" : "center" }]}>{v.title}</Text>
          <Text style={[s.sub, { fontSize: 14, marginTop: 6 }]}>{v.author}</Text>
          <Text style={[s.sub, { color: C.faint }]}>{v.tracks.length} أغنية • {Math.round(total / 60)} دقيقة</Text>
          <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 16 }}>
            <Pressable onPress={() => v.tracks[0] && play(v.tracks[0], v.tracks)} style={pill(true)}>
              <Icon name="play" color={C.bg} size={20} /><Text style={{ color: C.bg, fontWeight: "700" }}>تشغيل</Text>
            </Pressable>
            <Pressable onPress={() => { const sh = [...v.tracks].sort(() => Math.random() - 0.5); sh[0] && play(sh[0], sh); }} style={pill(false)}>
              <Icon name="shuffle" size={20} /><Text style={{ color: C.text, fontWeight: "700" }}>عشوائي</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <View style={{ paddingHorizontal: wide ? 16 : 8 }}>
        {v.tracks.map((t, i) => <SongRow key={t.id} t={t} list={v.tracks} index={i} onMore={moreHandler} />)}
      </View>
    </Page>
  );
}

function pill(primary: boolean) {
  return { flexDirection: "row-reverse" as const, alignItems: "center" as const, gap: 6, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: primary ? C.text : C.chip };
}

export function Library({ tab = "history" }: { tab?: "history" | "liked" | "downloads" }) {
  const wide = useWide();
  const h = history.use();
  const l = liked.use();
  const d = downloads.use();
  const tasks = useTasks().filter((t) => t.status !== "done");
  const list: Track[] = tab === "history" ? h : tab === "liked" ? l : d;
  return (
    <Page>
      <View style={{ flexDirection: "row-reverse", gap: 8, paddingHorizontal: wide ? 24 : 16, paddingTop: 10 }}>
        <Chip label="السجل" on={tab === "history"} onPress={() => go({ page: "library", tab: "history" })} />
        <Chip label="أغاني أعجبتني" on={tab === "liked"} onPress={() => go({ page: "library", tab: "liked" })} />
        <Chip label="التنزيلات" on={tab === "downloads"} onPress={() => go({ page: "library", tab: "downloads" })} />
      </View>
      {tab === "history" ? <View style={{ marginTop: 10 }}><SignIn /></View> : null}
      {tab === "downloads" && tasks.length ? <DownloadTasks /> : null}
      <View style={{ paddingHorizontal: wide ? 16 : 8, marginTop: 8 }}>
        {list.length ? list.map((t: any, i) => (
          tab === "downloads"
            ? <Hover key={t.uri} style={s.row} onPress={() => play(t, d, t.uri)}>
                <Art id={t.id} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={s.title} numberOfLines={2}>{t.title}</Text>
                  <Text style={s.sub}>{t.kind === "video" ? `فيديو ${t.height}p` : "صوت"} • على الجهاز</Text>
                </View>
              </Hover>
            : <SongRow key={t.id} t={t} list={list} index={i} onMore={moreHandler} />
        )) : <Empty text={tab === "history" ? "لم تستمع لشيء بعد" : tab === "liked" ? "اضغط ♡ على أي أغنية لتظهر هنا" : "لا توجد تنزيلات"} />}
      </View>
    </Page>
  );
}

function DownloadTasks() {
  const tasks = useTasks().filter((t) => t.status !== "done");
  const { cancelDownload } = require("../downloader");
  return (
    <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
      {tasks.map((t) => (
        <View key={t.key} style={[s.row, { backgroundColor: C.surface, marginBottom: 6 }]}>
          <Art id={t.track.id} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={s.title} numberOfLines={2}>{t.track.title}</Text>
            <Text style={[s.sub, t.status === "error" && { color: "#ff8a8a" }]}>
              {t.status === "error" ? t.error : t.status === "merge" ? "دمج الصوت مع الفيديو" : `${Math.round(t.progress * 100)}%`}
              {" • "}{t.choice.kind === "video" ? `فيديو ${t.choice.height}p` : "صوت"}
            </Text>
            {t.status === "run" ? (
              <View style={{ height: 3, backgroundColor: C.line, borderRadius: 2, marginTop: 6, overflow: "hidden" }}>
                <View style={{ height: 3, width: `${t.progress * 100}%`, backgroundColor: C.accent, alignSelf: "flex-end" }} />
              </View>
            ) : null}
          </View>
          <Pressable onPress={() => cancelDownload(t.key)} hitSlop={10}><Icon name="close" size={18} color={C.dim} /></Pressable>
        </View>
      ))}
    </View>
  );
}

/** Set by the shell: opens the song menu (download etc.). */
export let moreHandler: (t: Track) => void = () => {};
export function setMoreHandler(f: (t: Track) => void) {
  moreHandler = f;
}

export function Pages() {
  const r = useRoute();
  switch (r.page) {
    case "home": return <Home />;
    case "explore": return <Explore />;
    case "search": return <SearchPage q={r.q} />;
    case "mood": return <MoodPage title={r.title} q={r.q} />;
    case "playlist": return <PlaylistPage id={r.id} />;
    case "library": return <Library tab={r.tab} />;
    case "settings": return <SettingsPage />;
  }
}

import { SettingsPage } from "./settings";
