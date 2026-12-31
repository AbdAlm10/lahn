import { useEffect, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, View } from "react-native";
import { missingFiles, playlist, radio, revealFile, searchCached, searchPlaylists, thumb, type Playlist } from "../api";
import { getPlayer, play, setExpanded, toggle, usePlayerValue } from "../player";
import { downloads, history, liked, type Track } from "../store";
import { cancelDownload, useTasks } from "../downloader";
import SignIn from "../SignIn";
import { setArt } from "./light";
import { go, useRoute } from "./nav";
import { Art, Card, CardsWait, Chip, Empty, IconBtn, Like, Pill, PlaylistCard, QuickPicks, RowsWait, Shelf, SongRow, Wait, isWeb, s, useGutter, useWide } from "./parts";
import Icon from "./Icon";
import { Text } from "./Text";
import { SettingsPage } from "./settings";
import { C, R, css, data } from "./theme";

/** Moods. YouTube Music's own mood pages are closed in Syria, so each one is a search on
 *  regular YouTube. `hue` is the light it gives off. */
export const MOODS: { label: string; q: string; hue: number }[] = [
  { label: "طاقة", q: "أغاني حماسية", hue: 48 },
  { label: "استرخاء", q: "موسيقى هادئة", hue: 190 },
  { label: "تمارين", q: "workout music", hue: 28 },
  { label: "رومانسي", q: "أغاني رومانسية", hue: 5 },
  { label: "حزين", q: "أغاني حزينة", hue: 255 },
  { label: "حفلات", q: "أغاني حفلات", hue: 335 },
  { label: "تركيز", q: "موسيقى للدراسة والتركيز", hue: 155 },
  { label: "نوم", q: "موسيقى للنوم", hue: 280 },
  { label: "طرب", q: "طرب أصيل", hue: 75 },
  { label: "دبكة", q: "دبكات", hue: 125 },
];

const SHELVES = [
  { title: "روائع الطرب", q: "روائع الطرب العربي" },
  { title: "أغاني عربية جديدة", q: "أغاني عربية جديدة" },
  { title: "أجواء هادئة", q: "موسيقى هادئة عربية" },
];

const OFFLINE = "تأكد من الإنترنت، أو من الـVPN إن كان يوتيوب محجوبًا عندك.";

function useLoad<T>(f: () => Promise<T>, deps: any[]) {
  const [v, setV] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    setV(null);
    setErr("");
    f().then((x) => live && setV(x)).catch((e) => live && setErr(e?.message || "تعذر التحميل"));
    return () => {
      live = false;
    };
  }, [...deps, round]);
  return { v, err, retry: () => setRound((r) => r + 1) };
}

/** Until something plays, the page's main picture lights the room. */
function useRoomLight(id?: string) {
  useEffect(() => {
    if (id && !getPlayer().track) setArt(id);
  }, [id]);
}

function Page({ children }: { children: ReactNode }) {
  // Room at the end for the glass player bar floating over it.
  const bar = usePlayerValue((p) => !!p.track);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: useWide() ? (bar ? 140 : 40) : 24 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function Failed({ retry }: { retry: () => void }) {
  return <Empty text="ما قدرنا نوصل ليوتيوب" hint={OFFLINE} action="حاول مرة ثانية" onAction={retry} />;
}

function Title({ children }: { children: string }) {
  const g = useGutter();
  return <Text accessibilityRole="header" style={[s.h1, { paddingHorizontal: g, marginTop: 6 }]}>{children}</Text>;
}

function Chips({ active }: { active?: string }) {
  const g = useGutter();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: g, paddingVertical: 8, flexDirection: "row-reverse", flexGrow: 1 }}>
      {MOODS.map((m) => (
        <Chip key={m.label} label={m.label} on={active === m.label} onPress={() => go({ page: "mood", title: m.label, q: m.q })} />
      ))}
    </ScrollView>
  );
}

function PlaylistShelf({ title, q }: { title: string; q: string }) {
  const { v, err } = useLoad(() => searchPlaylists(q), [q]);
  if (err || (v && !v.length)) return null;
  return (
    <Shelf key={v ? "ready" : "wait"} title={title}>
      {v ? v.slice(0, 12).map((p: Playlist) => <PlaylistCard key={p.id} p={p} />) : <CardsWait />}
    </Shelf>
  );
}

/** The opening shot: the last song (or the first pick), its picture melting into the room. */
function Hero({ t, list }: { t: Track | null; list: Track[] }) {
  const wide = useWide();
  const g = useGutter();
  const current = usePlayerValue((p) => p.track?.id === t?.id && !!t);
  const playing = usePlayerValue((p) => p.playing);
  const h = 330;
  const press = () => (current ? toggle() : t && play(t, list.length > 1 ? list : undefined));
  return (
    <View style={{ height: h, marginTop: wide ? 4 : 0, marginHorizontal: wide ? g : 0, justifyContent: "flex-end" }}>
      {t ? (
        <View style={[{ position: "absolute", top: 0, bottom: wide ? 0 : 100, left: 0, right: wide ? "30%" : 0, borderRadius: wide ? R.panel : 0, overflow: "hidden" },
          css({ maskImage: wide ? "linear-gradient(to right, #000 48%, transparent 98%)" : "linear-gradient(#000 30%, transparent 98%)" })]}>
          <HeroPicture id={t.id} />
        </View>
      ) : null}
      <View style={{ alignSelf: "flex-end", width: wide ? "46%" : "100%", paddingHorizontal: wide ? 0 : g, paddingBottom: wide ? 26 : 4 }}>
        {t ? (
          <Text accessibilityRole="header" numberOfLines={wide ? 3 : 2}
            style={[{ color: C.text, fontSize: wide ? 33 : 23, lineHeight: wide ? 48 : 34, fontWeight: "600", textAlign: "right", writingDirection: "rtl" }, css({ textWrap: "balance", textShadow: "0 2px 24px rgba(0,0,0,.55)" })]}>{t.title}</Text>
        ) : <View style={{ alignItems: "flex-end", gap: 14 }}><Wait w="90%" h={30} /><Wait w="60%" h={30} /></View>}
        {t ? <Text style={[s.sub, { fontSize: 15, lineHeight: 26, marginTop: 4 }]} numberOfLines={1}>{t.author}</Text> : null}
        {t ? (
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, marginTop: wide ? 20 : 12 }}>
            <Pill primary icon={current && playing ? "pause" : "play"} label={current && playing ? "إيقاف مؤقت" : "تشغيل"} onPress={press} />
            <Pill icon="lyrics" label="الكلمات" onPress={() => { if (!current) press(); setExpanded(true, "lyrics"); }} />
            <Like t={t} size={22} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function HeroPicture({ id }: { id: string }) {
  const [sharp, setSharp] = useState("");
  useEffect(() => {
    let live = true;
    const u = `https://i.ytimg.com/vi/${id}/hq720.jpg`;
    setSharp("");
    Image.getSize(u, (w) => live && w > 320 && setSharp(u), () => {});
    return () => {
      live = false;
    };
  }, [id]);
  return <Image source={{ uri: sharp || thumb(id, "medium") }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />;
}

export function Home() {
  const h = history.use();
  // The picks come from the last song when the page opened: they must not reshuffle under
  // the finger each time something plays.
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => {
    history.ready.then(() => setSeed(history.get()[0]?.id ?? ""));
  }, []);
  const { v: picks, err, retry } = useLoad(() => (seed === null ? new Promise<Track[]>(() => {}) : seed ? radio(seed) : searchCached("أغاني عربية")), [seed]);
  const hero = h[0] ?? picks?.[0] ?? null;
  useRoomLight(hero?.id);
  if (err && !h.length) return <Page><Failed retry={retry} /></Page>;
  return (
    <Page>
      <Hero t={hero} list={h[0] ? [] : picks ?? []} />
      <View style={{ height: 22 }} />
      <Chips />
      {err ? <Failed retry={retry} /> : <QuickPicks tracks={picks ? picks.filter((t) => t.id !== seed).slice(0, 16) : null} onMore={moreHandler} />}
      {h.length > 2 ? (
        <Shelf title="استمع مرة أخرى">
          {h.slice(1, 13).map((t) => <Card key={t.id} id={t.id} title={t.title} sub={t.author} onPress={() => play(t, h)} />)}
        </Shelf>
      ) : null}
      {SHELVES.map((x) => <PlaylistShelf key={x.q} {...x} />)}
    </Page>
  );
}

export function Explore() {
  const wide = useWide();
  const g = useGutter();
  return (
    <Page>
      <Title>المزاج</Title>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 12, paddingHorizontal: g, paddingTop: 14 }}>
        {MOODS.map((m) => (
          <Pressable key={m.label} accessibilityRole="button" {...data("press")} onPress={() => go({ page: "mood", title: m.label, q: m.q })}
            style={[{ flexGrow: 1, flexBasis: wide ? "18%" : "46%", height: wide ? 128 : 96, justifyContent: "flex-end", padding: 16, borderRadius: 20, overflow: "hidden", backgroundColor: `hsl(${m.hue},38%,20%)` },
              css({ backgroundColor: "rgba(255,255,255,.05)", backgroundImage: `radial-gradient(130% 150% at 0% 0%, oklch(.66 .15 ${m.hue} / .85), oklch(.42 .11 ${m.hue + 18} / .5) 48%, transparent 100%)` })]}>
            <Text style={{ color: C.text, fontSize: 18, lineHeight: 28, fontWeight: "600", textAlign: "right" }}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
      <PlaylistShelf title="أشهر قوائم التشغيل" q="top arabic songs playlist" />
      <PlaylistShelf title="من سوريا" q="أغاني سورية" />
    </Page>
  );
}

export function SearchPage({ q }: { q: string }) {
  const wide = useWide();
  const g = useGutter();
  const { v: songs, err, retry } = useLoad(() => searchCached(q), [q]);
  const { v: lists } = useLoad(() => searchPlaylists(q), [q]);
  const top = songs?.[0];
  useRoomLight(top?.id);
  if (err) return <Page><Failed retry={retry} /></Page>;
  if (songs && !songs.length) return <Page><Empty text={`ما لقينا شي لـ«${q}»`} hint="جرّب اسم الفنان لحاله، أو اكتبه بلغة ثانية." /></Page>;
  return (
    <Page>
      <View style={{ flexDirection: wide ? "row-reverse" : "column", gap: wide ? 32 : 16, paddingHorizontal: g, marginTop: 10 }}>
        <View style={{ width: wide ? 380 : "100%" }}>
          {top ? (
            <Pressable onPress={() => play(top)} accessibilityRole="button" accessibilityLabel={`تشغيل ${top.title}`} {...data("press")}>
              <TopPicture id={top.id} />
              <Text style={[s.h2, { marginTop: 16 }]} numberOfLines={3}>{top.title}</Text>
              <Text style={[s.sub, { fontSize: 14.5, lineHeight: 24 }]}>{top.author}</Text>
            </Pressable>
          ) : <Wait w="100%" h={214} round={18} />}
        </View>
        <View style={{ flex: wide ? 1 : undefined }}>
          {songs ? songs.slice(1, wide ? 7 : 6).map((t) => <SongRow key={t.id} t={t} list={songs} onMore={moreHandler} />) : <RowsWait n={5} />}
        </View>
      </View>
      {lists?.length ? (
        <Shelf title="قوائم التشغيل">{lists.slice(0, 12).map((p) => <PlaylistCard key={p.id} p={p} />)}</Shelf>
      ) : null}
      {songs && songs.length > 8 ? (
        <View style={{ paddingHorizontal: g, marginTop: 30 }}>
          <Text accessibilityRole="header" style={[s.h2, { marginBottom: 8 }]}>نتائج أكثر</Text>
          {songs.slice(wide ? 7 : 6).map((t) => <SongRow key={t.id} t={t} list={songs} onMore={moreHandler} />)}
        </View>
      ) : null}
    </Page>
  );
}

function TopPicture({ id }: { id: string }) {
  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 18, overflow: "hidden" }}>
      <HeroPicture id={id} />
      <View style={{ position: "absolute", left: 14, bottom: 14, width: 52, height: 52, borderRadius: 26, backgroundColor: C.text, alignItems: "center", justifyContent: "center" }}>
        <Icon name="play" color={C.bg} size={22} />
      </View>
    </View>
  );
}

export function MoodPage({ title, q }: { title: string; q: string }) {
  const { v: songs, err, retry } = useLoad(() => searchCached(q), [q]);
  return (
    <Page>
      <Title>{title}</Title>
      <Chips active={title} />
      {err ? <Failed retry={retry} /> : <QuickPicks tracks={songs} title="أغاني" onMore={moreHandler} />}
      <PlaylistShelf title="قوائم تشغيل" q={q} />
    </Page>
  );
}

export function PlaylistPage({ id, title }: { id: string; title?: string }) {
  const wide = useWide();
  const g = useGutter();
  const { v, err, retry } = useLoad(() => playlist(id), [id]);
  if (err) return <Page><Failed retry={retry} /></Page>;
  const cover = v?.tracks[0]?.id;
  useRoomLight(cover);
  const total = v?.tracks.reduce((a, t) => a + t.duration, 0) ?? 0;
  const shuffled = () => {
    const sh = [...v!.tracks];
    for (let i = sh.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [sh[i], sh[j]] = [sh[j], sh[i]];
    }
    play(sh[0], sh);
  };
  const size = wide ? 196 : 180;
  return (
    <Page>
      <View style={{ flexDirection: wide ? "row-reverse" : "column", alignItems: "center", gap: wide ? 32 : 18, padding: g, paddingBottom: 26 }}>
        {cover ? <Art id={cover} size={size} ratio={16 / 9} round={18} big /> : <Wait w={(size * 16) / 9} h={size} round={18} />}
        <View style={{ flex: wide ? 1 : undefined, alignItems: wide ? "flex-end" : "center" }}>
          <Text accessibilityRole="header" numberOfLines={3} style={{ color: C.text, fontSize: wide ? 30 : 23, lineHeight: wide ? 44 : 35, fontWeight: "600", textAlign: wide ? "right" : "center", writingDirection: "rtl" }}>{v?.title || title || ""}</Text>
          {v ? <Text style={[s.sub, { fontSize: 14.5, lineHeight: 26, marginTop: 4 }]}>{[v.author, `${v.tracks.length} أغنية`, `${Math.round(total / 60)} دقيقة`].filter(Boolean).join(" • ")}</Text> : null}
          {cover ? (
            <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 18 }}>
              <Pill primary icon="play" label="تشغيل" onPress={() => play(v!.tracks[0], v!.tracks)} />
              <Pill icon="shuffle" label="عشوائي" onPress={shuffled} />
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ paddingHorizontal: g - 10 }}>
        {v ? v.tracks.map((t, i) => <SongRow key={t.id} t={t} list={v.tracks} index={i} onMore={moreHandler} />) : <RowsWait n={8} />}
        {v && !v.tracks.length ? <Empty text="هذه القائمة فارغة أو خاصة" /> : null}
      </View>
    </Page>
  );
}

const TABS = [["history", "السجل"], ["liked", "أغاني أعجبتني"], ["downloads", "التنزيلات"]] as const;
const EMPTY = {
  history: ["لسا ما سمعت شي", "كل أغنية بتشغّلها بتنحفظ هون، على هذا الجهاز فقط."],
  liked: ["ما في أغاني محفوظة", "اضغط على القلب جنب أي أغنية لتلاقيها هون."],
  downloads: ["ما في تنزيلات", "من قائمة أي أغنية اختر «تنزيل» واسمعها بلا إنترنت."],
} as const;

export function Library({ tab = "history" }: { tab?: "history" | "liked" | "downloads" }) {
  const g = useGutter();
  const h = history.use();
  const l = liked.use();
  const d = downloads.use();
  useEffect(() => {
    // Files deleted from the folder leave the list too.
    if (tab !== "downloads" || !isWeb || !d.length) return;
    missingFiles(d.map((x) => x.uri)).then((gone) => gone.length && downloads.set((a) => a.filter((x) => !gone.includes(x.uri)))).catch(() => {});
  }, [tab]);
  const list: Track[] = tab === "history" ? h : tab === "liked" ? l : d;
  return (
    <Page>
      <Title>المكتبة</Title>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, paddingHorizontal: g, paddingTop: 10, paddingBottom: 14 }}>
        {TABS.map(([k, label]) => <Chip key={k} label={label} on={tab === k} onPress={() => go({ page: "library", tab: k })} />)}
      </View>
      {tab === "history" ? <SignIn /> : null}
      {tab === "downloads" ? <DownloadTasks /> : null}
      <View style={{ paddingHorizontal: g - 10 }}>
        {!list.length ? <Empty text={EMPTY[tab][0]} hint={EMPTY[tab][1]} /> : tab !== "downloads"
          ? list.map((t, i) => <SongRow key={t.id} t={t} list={list} index={i} onMore={moreHandler} />)
          : d.map((t) => (
              <SongRow key={t.uri} t={{ ...t, author: `${t.kind === "video" ? `فيديو ${t.height}p` : "صوت"} • ${t.author}` }} list={d}
                right={isWeb ? <IconBtn name="folder" label="إظهار الملف في المجلد" color={C.dim} onPress={() => revealFile(t.uri).catch(() => {})} /> : <></>} />
            ))}
      </View>
    </Page>
  );
}

function DownloadTasks() {
  const g = useGutter();
  const tasks = useTasks().filter((t) => t.status !== "done");
  return (
    <View style={{ paddingHorizontal: g }}>
      {tasks.map((t) => (
        <View key={t.key} style={[s.row, { backgroundColor: C.surface, marginBottom: 8 }]}>
          <Art id={t.track.id} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={s.title} numberOfLines={1}>{t.track.title}</Text>
            <Text style={[s.sub, t.status === "error" && { color: C.error }]}>
              {t.status === "error" ? `توقف التنزيل: ${t.error}` : t.status === "merge" ? "عم يتجهّز الملف" : `${Math.round(t.progress * 100)}%`}
              {" • "}{t.choice.kind === "video" ? `فيديو ${t.choice.height}p` : "صوت"}
            </Text>
            {t.status === "run" ? (
              <View style={{ height: 3, backgroundColor: C.line, borderRadius: 2, marginTop: 6, overflow: "hidden" }}>
                <View style={{ height: 3, width: `${t.progress * 100}%`, backgroundColor: C.accent, alignSelf: "flex-end" }} />
              </View>
            ) : null}
          </View>
          {t.status === "error" || Platform.OS !== "web" ? <IconBtn name="close" label="إزالة" size={16} color={C.dim} onPress={() => cancelDownload(t.key)} /> : null}
        </View>
      ))}
    </View>
  );
}

/** Set by the shell: opens the song menu (download etc.). */
let openMenu: (t: Track) => void = () => {};
export const moreHandler = (t: Track) => openMenu(t);
export function setMoreHandler(f: (t: Track) => void) {
  openMenu = f;
}

export function Pages() {
  const r = useRoute();
  switch (r.page) {
    case "home": return <Home />;
    case "explore": return <Explore />;
    case "search": return <SearchPage q={r.q} />;
    case "mood": return <MoodPage title={r.title} q={r.q} />;
    case "playlist": return <PlaylistPage id={r.id} title={r.title} />;
    case "library": return <Library tab={r.tab} />;
    case "settings": return <SettingsPage />;
  }
}
