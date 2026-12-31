import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { lyrics, time, type LyricLine } from "../api";
import { cycleRepeat, next, playAt, prev, seek, setExpanded, setPanel, setShuffle, setVideo, setVolume, toggle, toggleMute, usePlayer, usePlayerValue } from "../player";
import { settings, type Track } from "../store";
import VideoPane from "../VideoPane";
import { Echo } from "./Ambient";
import { toggleFull, useFull } from "./full";
import { Art, IconBtn, Like, Seg, Slider, desktop, isWeb, s, useWide } from "./parts";
import { moreHandler } from "./pages";
import Icon from "./Icon";
import { Text } from "./Text";
import { C, R, css, data, glass } from "./theme";

/** Height the floating player bar takes at the bottom of a wide window. */
export const BAR = 112;

function Seek({ times }: { times?: boolean }) {
  const p = usePlayer();
  const bar = <Slider value={p.position} max={p.duration} onChange={seek} label="موضع التشغيل" text={time} color={C.accent} />;
  if (!times) return <View style={{ flexDirection: "row" }}>{bar}</View>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, width: "100%" }}>
      <Text style={st.t}>{time(p.position)}</Text>
      {bar}
      <Text style={st.t}>{time(p.duration)}</Text>
    </View>
  );
}

function PlayBtn({ size = 44 }: { size?: number }) {
  const playing = usePlayerValue((p) => p.playing);
  const loading = usePlayerValue((p) => p.loading);
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={playing ? "إيقاف مؤقت" : "تشغيل"} {...data("press")}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.text, alignItems: "center", justifyContent: "center" }}>
      {loading ? <ActivityIndicator color={C.bg} /> : <Icon name={playing ? "pause" : "play"} size={size * 0.44} color={C.bg} />}
    </Pressable>
  );
}

function Controls({ big }: { big?: boolean }) {
  const shuffle = usePlayerValue((p) => p.shuffle);
  const repeat = usePlayerValue((p) => p.repeat);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: big ? 16 : 8 }}>
      <IconBtn name="shuffle" label="ترتيب عشوائي" size={big ? 22 : 18} on={shuffle} color={C.dim} onPress={() => setShuffle(!shuffle)} />
      <IconBtn name="prev" label="السابق" size={big ? 28 : 21} onPress={prev} />
      <PlayBtn size={big ? 68 : 44} />
      <IconBtn name="next" label="التالي" size={big ? 28 : 21} onPress={() => next()} />
      <IconBtn name={repeat === "one" ? "repeatOne" : "repeat"} label={repeat === "one" ? "تكرار الأغنية" : repeat === "all" ? "تكرار القائمة" : "بدون تكرار"}
        size={big ? 22 : 18} on={repeat !== "off"} color={C.dim} onPress={cycleRepeat} />
    </View>
  );
}

function Volume() {
  const v = settings.use().volume;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", width: 128 }}>
      <IconBtn name={v === 0 ? "mute" : v < 0.5 ? "volumeLow" : "volume"} label={v ? "كتم الصوت" : "إلغاء الكتم"} color={C.dim} size={19} onPress={toggleMute} />
      <Slider value={v} max={1} live onChange={setVolume} label="مستوى الصوت" />
    </View>
  );
}

function Names({ t }: { t: Track }) {
  const error = usePlayerValue((p) => p.error);
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.title} numberOfLines={1}>{t.title}</Text>
      <Text style={[s.sub, error ? { color: C.error } : null]} numberOfLines={1}>{error || t.author}</Text>
    </View>
  );
}

/** Floats over the page on glass: the whole player on a wide window, a mini one on a phone. */
export function PlayerBar() {
  const wide = useWide();
  const expanded = usePlayerValue((p) => p.expanded);
  const video = usePlayerValue((p) => p.video);
  const local = usePlayerValue((p) => p.local);
  const panel = usePlayerValue((p) => p.panel);
  const t = usePlayerTrack();
  if (!t || (!wide && expanded)) return null;
  if (!wide) {
    return (
      <Pressable onPress={() => setExpanded(true)} accessibilityLabel="فتح المشغّل" {...data("glass")} style={[glass, st.mini]}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 9, paddingBottom: 11 }}>
          <Art id={t.id} size={44} />
          <Names t={t} />
          <PlayBtn size={40} />
          <IconBtn name="next" label="التالي" onPress={() => next()} />
        </View>
        <MiniLine />
      </Pressable>
    );
  }
  const show = (what: "lyrics" | "queue") => (expanded ? setPanel(panel === what ? "none" : what) : setExpanded(true, what));
  return (
    <View {...data("glass", "chrome")} style={[glass, st.bar]}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, width: "29%" }}>
        <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityLabel={expanded ? "إغلاق المشغّل" : "فتح المشغّل"} style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 14 }}>
          <Art id={t.id} size={60} round={12} />
          <Names t={t} />
        </Pressable>
        <Like t={t} />
      </View>
      <View style={{ flex: 1, alignItems: "center", paddingHorizontal: 28 }}>
        <Controls />
        <View style={{ width: "100%", maxWidth: 620, marginTop: 2 }}><Seek times /></View>
      </View>
      <View style={{ width: "29%", flexDirection: "row", alignItems: "center" }}>
        <IconBtn name={expanded ? "down" : "up"} label={expanded ? "إغلاق المشغّل" : "فتح المشغّل"} color={C.dim} onPress={() => setExpanded(!expanded)} />
        {!local ? <IconBtn name="video" label="الفيديو" on={video} color={C.dim} onPress={() => { setVideo(!video); if (!video) setExpanded(true, "none"); }} /> : null}
        <IconBtn name="lyrics" label="الكلمات" on={expanded && panel === "lyrics"} color={C.dim} onPress={() => show("lyrics")} />
        <IconBtn name="queue" label="قائمة التالي" on={expanded && panel === "queue"} color={C.dim} onPress={() => show("queue")} />
        <View style={{ flex: 1 }} />
        <Volume />
      </View>
    </View>
  );
}

function usePlayerTrack() {
  return usePlayerValue((p) => p.track);
}

function MiniLine() {
  const p = usePlayer();
  return (
    <View style={{ position: "absolute", bottom: 0, left: 14, right: 14, height: 2, backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 2 }}>
      <View style={{ height: 2, width: `${p.duration ? Math.min(100, (p.position / p.duration) * 100) : 0}%`, backgroundColor: C.accent, borderRadius: 2 }} />
    </View>
  );
}

function Lyrics({ t, compact }: { t: Track; compact?: boolean }) {
  const position = usePlayerValue((p) => p.position);
  const [data_, setData] = useState<{ synced: LyricLine[] | null; plain: string } | null | undefined>(undefined);
  const ref = useRef<any>(null);
  const ys = useRef<number[]>([]);
  const [h, setH] = useState(400);
  useEffect(() => {
    let live = true;
    setData(undefined);
    ys.current = [];
    ref.current?.scrollTo({ y: 0, animated: false });
    lyrics(t).then((x) => live && setData(x)).catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [t.id]);
  const lines = data_?.synced;
  let at = -1;
  if (lines) for (let i = 0; i < lines.length && lines[i].t <= position + 0.25; i++) at = i;
  useEffect(() => {
    if (at >= 0 && ys.current[at] != null) ref.current?.scrollTo({ y: Math.max(0, ys.current[at] - h * 0.36), animated: true });
  }, [at, h]);
  if (data_ === undefined) return <ActivityIndicator color={C.dim} style={{ marginTop: 60 }} />;
  if (!data_ || (!lines && !data_.plain)) {
    const none = <Text style={{ color: C.dim, fontSize: 15, lineHeight: 26, textAlign: "center", paddingVertical: 14 }}>ما في كلمات محفوظة لهذه الأغنية</Text>;
    if (compact) return <View style={{ paddingTop: 36 }}>{none}</View>;
    // Don't leave half the stage empty: show what plays next instead.
    return <View {...data("glass")} style={[glass, st.side]}>{none}<View style={{ flex: 1 }}><Queue /></View></View>;
  }
  const size = compact ? 23 : 31;
  // Foreign lyrics start from their own side.
  const all = lines ? lines.map((l) => l.text).join("") : data_.plain;
  const align = (all.match(/[A-Za-z]/g)?.length ?? 0) > all.length / 2 ? "left" : "right";
  return (
    <ScrollView ref={ref} showsVerticalScrollIndicator={false} onLayout={(e) => setH(e.nativeEvent.layout.height)}
      contentContainerStyle={{ paddingTop: compact ? 30 : 60, paddingBottom: h * 0.6, paddingHorizontal: 12 }}
      style={css({ maskImage: "linear-gradient(transparent, #000 14%, #000 78%, transparent)" })}>
      <View {...data("lines")}>
        {lines
          ? lines.map((l, i) => {
              // Lines go out of focus the further they are from the one being sung.
              const far = Math.abs(i - Math.max(at, 0));
              return (
                <Pressable key={i} {...data("line")} accessibilityRole="button" onLayout={(e) => (ys.current[i] = e.nativeEvent.layout.y)} onPress={() => seek(l.t)}
                  style={[{ paddingVertical: compact ? 6 : 9, opacity: i === at ? 1 : far < 2 ? 0.66 : 0.5 }, css({ filter: i === at ? "none" : `blur(${Math.min(2.2, far * 0.55)}px)` })]}>
                  <Text style={{ color: C.text, fontWeight: "600", textAlign: align, writingDirection: "rtl", fontSize: size, lineHeight: size * 1.5 }}>{l.text || "♪"}</Text>
                </Pressable>
              );
            })
          : <Text style={{ color: C.text, textAlign: align, writingDirection: "rtl", fontSize: compact ? 18 : 21, lineHeight: compact ? 34 : 40 }}>{data_.plain}</Text>}
      </View>
    </ScrollView>
  );
}

function Queue() {
  const p = usePlayer();
  const i = p.queue.findIndex((x) => x.id === p.track?.id);
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 6 }}>
      {p.queue.slice(Math.max(0, i)).map((t, k) => (
        <Pressable key={t.id + k} accessibilityRole="button" {...data("press")} onPress={() => (k ? playAt(t) : toggle())} style={[s.row, k === 0 && { backgroundColor: C.hover }]}>
          <Art id={t.id} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[s.title, k === 0 && { color: C.accent }]} numberOfLines={1}>{t.title}</Text>
            <Text style={s.sub} numberOfLines={1}>{t.author}</Text>
          </View>
          <Text style={s.len}>{time(t.duration)}</Text>
        </Pressable>
      ))}
      {p.queue.length <= 1 && !p.local ? <ActivityIndicator color={C.dim} style={{ marginTop: 20 }} /> : null}
    </ScrollView>
  );
}

const HEIGHTS = [240, 360, 480, 720, 1080];
function Quality() {
  const v = settings.use().videoHeight;
  return <Seg small value={v} options={HEIGHTS.map((h) => [h, `${h}p`] as [number, string])} onChange={(videoHeight) => settings.set((x) => ({ ...x, videoHeight }))} />;
}

/** The stage: the picture in the middle of its own light, words or queue beside it. The room's
 *  light (Ambient) stays behind it, so opening it only dims the app away. */
export function NowPlaying() {
  const wide = useWide();
  const { width, height } = useWindowDimensions();
  const full = useFull();
  const expanded = usePlayerValue((p) => p.expanded);
  const video = usePlayerValue((p) => p.video);
  const local = usePlayerValue((p) => p.local);
  const panel = usePlayerValue((p) => p.panel);
  const t = usePlayerTrack();
  if (!expanded || !t) return null;

  const top = (
    <View {...data("drag", "chrome")} style={{ flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: wide ? 20 : 12, paddingTop: Platform.OS === "android" ? 38 : 12, paddingBottom: 8, zIndex: 2 }}>
      <View style={{ width: wide ? 130 : 84, flexDirection: "row-reverse", marginRight: desktop ? 140 : 0 }}>
        <IconBtn name="down" label="إغلاق المشغّل" size={24} onPress={() => setExpanded(false)} />
      </View>
      <View style={{ flex: 1, alignItems: "center" }}>
        {!local ? <View><Seg value={video ? "v" : "a"} options={[["a", "أغنية"], ["v", "فيديو"]]} onChange={(x) => { setVideo(x === "v"); if (wide) setPanel(x === "v" ? "none" : "lyrics"); }} /></View> : null}
      </View>
      <View style={{ width: wide ? 130 : 84, flexDirection: "row", marginLeft: desktop ? 140 : 0 }}>
        <IconBtn name="more" label="خيارات الأغنية" onPress={() => moreHandler(t)} />
        {isWeb && wide ? <IconBtn name={full ? "fullOff" : "full"} label={full ? "إنهاء ملء الشاشة" : "ملء الشاشة"} onPress={toggleFull} /> : null}
      </View>
    </View>
  );

  if (wide) {
    const side = panel !== "none" && !(full && video);
    const room = height - BAR - 60 - 130; // between the top row and the bar, minus the title
    const space = side ? width * 0.52 : width - 96;
    const vw = full ? Math.min(width, (height * 16) / 9) : Math.min(space, ((room - 44) * 16) / 9, 1500);
    const art = Math.max(180, Math.min(room, space, 540));
    if (full && video) {
      return (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 }}>{top}</View>
          <View style={{ width: vw }}><Echo ratio={16 / 9}><VideoPane id={t.id} /></Echo></View>
        </View>
      );
    }
    return (
      <View style={StyleSheet.absoluteFill}>
        {top}
        <View {...data("stage")} style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 48, gap: 56, paddingBottom: BAR }}>
          <View style={{ flex: 1, alignItems: "center" }}>
            <View style={{ width: video ? vw : art, borderRadius: 18 }}>
              <Echo ratio={video ? 16 / 9 : 1}>{video ? <View style={{ borderRadius: 18 }}><VideoPane id={t.id} /></View> : <Art id={t.id} size={art} round={18} big />}</Echo>
            </View>
            <View style={{ width: video ? vw : Math.max(art, 420), maxWidth: "100%", marginTop: 26, flexDirection: "row-reverse", alignItems: "center", gap: 20 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 23, lineHeight: 34, fontWeight: "600", textAlign: video ? "right" : "center", writingDirection: "rtl" }} numberOfLines={2}>{t.title}</Text>
                <Text style={{ color: C.dim, fontSize: 15, lineHeight: 26, textAlign: video ? "right" : "center", writingDirection: "rtl" }} numberOfLines={1}>{t.author}</Text>
              </View>
              {video ? <View><Quality /></View> : null}
            </View>
          </View>
          {side ? (
            <View style={{ width: "42%", height: "94%" }}>
              {panel === "lyrics" ? <Lyrics t={t} /> : <View {...data("glass")} style={[glass, st.side]}><Queue /></View>}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  const art = Math.min(width - 88, height * 0.36);
  return (
    <View style={StyleSheet.absoluteFill}>
      {top}
      <View {...data("stage")} style={{ flex: 1, paddingHorizontal: 24 }}>
        {video ? <View style={{ marginHorizontal: -24 }}><Echo ratio={16 / 9}><VideoPane id={t.id} /></Echo></View>
          : panel !== "queue" ? <View style={{ alignItems: "center", marginTop: 14 }}><Echo><Art id={t.id} size={art} round={18} big /></Echo></View> : null}
        <View style={{ flex: 1, marginTop: 14, marginHorizontal: -8 }}>
          {panel === "queue" ? <Queue /> : video ? <View style={{ alignItems: "center", paddingTop: 10 }}><View><Quality /></View></View> : <Lyrics t={t} compact />}
        </View>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", marginTop: 10, marginBottom: 6 }}>
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { fontSize: 19, lineHeight: 28, fontWeight: "600" }]} numberOfLines={2}>{t.title}</Text>
            <Text style={[s.sub, { fontSize: 14.5, lineHeight: 24 }]} numberOfLines={1}>{t.author}</Text>
          </View>
          <Like t={t} size={24} />
        </View>
        <Seek times />
        <View style={{ marginVertical: 12 }}><Controls big /></View>
        <View style={{ alignItems: "center", paddingBottom: 22 }}>
          <View><Seg value={panel === "queue" ? "queue" : "lyrics"} options={[["lyrics", video ? "الفيديو" : "الكلمات"], ["queue", "التالي"]]} onChange={(x) => setPanel(x as any)} /></View>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { position: "absolute", left: 14, right: 14, bottom: 14, height: BAR - 26, borderRadius: R.panel, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 16, zIndex: 20 },
  mini: { marginHorizontal: 10, marginBottom: 8, borderRadius: 18, overflow: "hidden" },
  side: { flex: 1, borderRadius: R.panel, overflow: "hidden" },
  t: { color: C.dim, fontSize: 12, minWidth: 38, textAlign: "center", fontVariant: ["tabular-nums"] },
});
