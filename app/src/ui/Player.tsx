import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { lyrics, thumb, time, type LyricLine } from "../api";
import { cycleRepeat, next, playAt, prev, seek, setExpanded, setShuffle, setVideo, toggle, usePlayer } from "../player";
import { liked, toggleLike, type Track } from "../store";
import VideoPane from "../VideoPane";
import { Art, IconBtn, s, useWide } from "./parts";
import Icon from "./Icon";
import { C } from "./theme";

/** Progress you can tap to seek. Left to right, like every media player. */
function Seek({ height = 4, big }: { height?: number; big?: boolean }) {
  const p = usePlayer();
  const [w, setW] = useState(1);
  const pct = p.duration ? Math.min(1, p.position / p.duration) : 0;
  return (
    <Pressable onLayout={(e) => setW(e.nativeEvent.layout.width)} hitSlop={{ top: 10, bottom: 10 }}
      onPress={(e) => { if (!p.video && p.duration) seek((e.nativeEvent.locationX / w) * p.duration); }}
      style={{ height: big ? 18 : height, justifyContent: "center" }}>
      <View style={{ height, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: height }}>
        <View style={{ height, width: `${pct * 100}%`, backgroundColor: big ? C.text : C.accent, borderRadius: height }} />
      </View>
    </Pressable>
  );
}

function PlayBtn({ size = 44 }: { size?: number }) {
  const p = usePlayer();
  return (
    <Pressable onPress={toggle} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.text, alignItems: "center", justifyContent: "center" }}>
      {p.loading ? <ActivityIndicator color={C.bg} /> : <Icon name={p.playing ? "pause" : "play"} size={size * 0.55} color={C.bg} />}
    </Pressable>
  );
}

function Controls({ size = 44 }: { size?: number }) {
  const p = usePlayer();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: size > 50 ? 22 : 12 }}>
      <IconBtn name="shuffle" color={p.shuffle ? C.accent : C.dim} onPress={() => setShuffle(!p.shuffle)} />
      <IconBtn name="prev" size={size > 50 ? 34 : 26} onPress={prev} />
      <PlayBtn size={size} />
      <IconBtn name="next" size={size > 50 ? 34 : 26} onPress={() => next()} />
      <IconBtn name={p.repeat === "one" ? "repeatOne" : "repeat"} color={p.repeat !== "off" ? C.accent : C.dim} onPress={cycleRepeat} />
    </View>
  );
}

function Like({ t, size = 20 }: { t: Track; size?: number }) {
  const on = liked.use().some((x) => x.id === t.id);
  return <IconBtn name={on ? "heartOn" : "heart"} size={size} color={on ? C.accent : C.dim} onPress={() => toggleLike(t)} />;
}

/** The bar along the bottom (ytm-rs's player bar), or the mini player on a phone. */
export function PlayerBar() {
  const p = usePlayer();
  const wide = useWide();
  const t = p.track;
  if (!t) return null;
  if (!wide) {
    return (
      <Pressable onPress={() => setExpanded(true)} style={st.mini}>
        <Seek height={2} />
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 8 }}>
          <Art id={t.id} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={s.title} numberOfLines={2}>{t.title}</Text>
            <Text style={[s.sub, p.error ? { color: "#ff8a8a" } : null]} numberOfLines={1}>{p.error || t.author}</Text>
          </View>
          <PlayBtn size={38} />
          <IconBtn name="next" size={24} onPress={() => next()} />
        </View>
      </Pressable>
    );
  }
  return (
    <View style={st.bar}>
      <Seek height={3} />
      <View style={{ flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 16, height: 72 }}>
        <Pressable onPress={() => setExpanded(true)} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, width: "30%" }}>
          <Art id={t.id} size={46} />
          <View style={{ flexShrink: 1 }}>
            <Text style={s.title} numberOfLines={2}>{t.title}</Text>
            <Text style={[s.sub, p.error ? { color: "#ff8a8a" } : null]} numberOfLines={1}>{p.error || t.author}</Text>
          </View>
          <Like t={t} />
        </Pressable>
        <View style={{ flex: 1, alignItems: "center" }}><Controls /></View>
        <View style={{ width: "30%", flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Text style={{ color: C.dim, fontSize: 12, marginRight: 8 }}>{time(p.position)} / {time(p.duration)}</Text>
          <IconBtn name="video" size={20} color={p.video ? C.accent : C.dim} onPress={() => { setVideo(!p.video); setExpanded(true); }} />
          <IconBtn name="lyrics" size={20} color={C.dim} onPress={() => setExpanded(true)} />
          <IconBtn name="up" color={C.dim} onPress={() => setExpanded(true)} />
        </View>
      </View>
    </View>
  );
}

function Lyrics({ t, compact }: { t: Track; compact?: boolean }) {
  const p = usePlayer();
  const [data, setData] = useState<{ synced: LyricLine[] | null; plain: string } | null | undefined>(undefined);
  const ref = useRef<any>(null);
  const ys = useRef<number[]>([]);
  useEffect(() => {
    setData(undefined);
    ys.current = [];
    lyrics(t).then(setData).catch(() => setData(null));
  }, [t.id]);
  const lines = data?.synced;
  const at = lines ? Math.max(0, lines.findIndex((l, i) => p.position >= l.t && (i === lines.length - 1 || p.position < lines[i + 1].t))) : -1;
  useEffect(() => {
    if (at >= 0 && ys.current[at] != null) ref.current?.scrollTo({ y: Math.max(0, ys.current[at] - 120), animated: true });
  }, [at]);
  if (data === undefined) return <ActivityIndicator color={C.dim} style={{ marginTop: 40 }} />;
  if (!data || (!lines && !data.plain)) return <Text style={[st.lyric, { color: C.faint, fontSize: 18 }]}>لا توجد كلمات لهذه الأغنية</Text>;
  const size = compact ? 22 : 34;
  return (
    <ScrollView ref={ref} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 40 }}>
      {lines
        ? lines.map((l, i) => (
            <Pressable key={i} onLayout={(e) => (ys.current[i] = e.nativeEvent.layout.y)} onPress={() => seek(l.t)}>
              <Text style={[st.lyric, { fontSize: size, lineHeight: size * 1.3, color: i === at ? C.text : i < at ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.3)" }]}>
                {l.text || "♪"}
              </Text>
            </Pressable>
          ))
        : <Text style={[st.lyric, { fontSize: compact ? 18 : 22, lineHeight: compact ? 30 : 36, color: C.dim }]}>{data.plain}</Text>}
    </ScrollView>
  );
}

function Queue() {
  const p = usePlayer();
  const i = p.queue.findIndex((x) => x.id === p.track?.id);
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
      {p.queue.slice(Math.max(0, i)).map((t, k) => (
        <Pressable key={t.id + k} onPress={() => playAt(t)} style={[s.row, k === 0 && { backgroundColor: "rgba(255,255,255,0.08)" }]}>
          <Art id={t.id} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={[s.title, k === 0 && { color: C.accent }]} numberOfLines={1}>{t.title}</Text>
            <Text style={s.sub} numberOfLines={1}>{t.author}</Text>
          </View>
          <Text style={s.len}>{time(t.duration)}</Text>
        </Pressable>
      ))}
      {p.queue.length <= 1 ? <ActivityIndicator color={C.dim} style={{ marginTop: 20 }} /> : null}
    </ScrollView>
  );
}

/** Full-screen "Now playing": the cover blurred behind everything, lyrics, up next. */
export function NowPlaying() {
  const p = usePlayer();
  const wide = useWide();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState<"lyrics" | "queue">("lyrics");
  const t = p.track;
  if (!p.expanded || !t) return null;
  const artSize = wide ? Math.min(height - 260, width * 0.36, 520) : Math.min(width - 48, height * 0.42);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 50 }]}>
      <Image source={{ uri: thumb(t.id, "medium") }} blurRadius={Platform.OS === "web" ? 60 : 25}
        style={[StyleSheet.absoluteFill, { opacity: 0.75, transform: [{ scale: 1.4 }] }]} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,8,12,0.55)" }]} />
      <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", padding: 12, paddingTop: Platform.OS === "android" ? 38 : 12 }}>
        <IconBtn name="down" size={28} onPress={() => setExpanded(false)} />
        {!p.local ? (
          <Pressable onPress={() => setVideo(!p.video)} style={{ flexDirection: "row-reverse", backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 999, padding: 3 }}>
            {[["أغنية", false], ["فيديو", true]].map(([l, v]) => (
              <View key={String(l)} style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, backgroundColor: p.video === v ? "rgba(255,255,255,0.18)" : "transparent" }}>
                <Text style={{ color: C.text, fontWeight: "700", fontSize: 13 }}>{l as string}</Text>
              </View>
            ))}
          </Pressable>
        ) : <View />}
        <View style={{ width: 42 }} />
      </View>

      {wide ? (
        <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 60, gap: 60 }}>
          <View style={{ width: p.video ? Math.max(artSize * 1.6, 560) : artSize }}>
            {p.video ? <VideoPane id={t.id} /> : <Art id={t.id} size={artSize} round={10} big />}
            <Text style={[s.title, { fontSize: 18, fontWeight: "800", marginTop: 16 }]}>{t.title}</Text>
            <Text style={[s.sub, { fontSize: 15 }]}>{t.author}</Text>
          </View>
          <View style={{ flex: 1, height: "80%" }}>
            <View style={{ flexDirection: "row-reverse", gap: 8, marginBottom: 8 }}>
              <TabBtn on={tab === "lyrics"} label="الكلمات" onPress={() => setTab("lyrics")} />
              <TabBtn on={tab === "queue"} label="التالي" onPress={() => setTab("queue")} />
            </View>
            {tab === "lyrics" ? <Lyrics t={t} /> : <Queue />}
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 24 }}>
          {tab === "lyrics" && !p.video ? (
            <>
              <View style={{ alignItems: "center", marginTop: 8 }}>
                <Art id={t.id} size={artSize} round={10} big />
              </View>
              <View style={{ flex: 1, marginTop: 8 }}><Lyrics t={t} compact /></View>
            </>
          ) : p.video ? (
            <>
              <View style={{ marginHorizontal: -24 }}><VideoPane id={t.id} /></View>
              <View style={{ flex: 1 }}><Queue /></View>
            </>
          ) : <View style={{ flex: 1 }}><Queue /></View>}
          <View style={{ flexDirection: "row-reverse", alignItems: "center", marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={[s.title, { fontSize: 20, fontWeight: "800" }]} numberOfLines={2}>{t.title}</Text>
              <Text style={[s.sub, { fontSize: 15 }]} numberOfLines={1}>{t.author}</Text>
            </View>
            <Like t={t} size={26} />
          </View>
          <Seek height={4} big />
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={st.t}>{time(p.position)}</Text>
            <Text style={st.t}>{time(p.duration)}</Text>
          </View>
          <View style={{ alignItems: "center", marginVertical: 10 }}><Controls size={64} /></View>
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-around", paddingBottom: 26 }}>
            <TabBtn on={tab === "lyrics"} label="الكلمات" onPress={() => setTab("lyrics")} />
            <TabBtn on={tab === "queue"} label="التالي" onPress={() => setTab("queue")} />
          </View>
        </View>
      )}

      {wide ? (
        <View style={{ paddingHorizontal: 40, paddingBottom: 18 }}>
          <Seek height={4} big />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={st.t}>{time(p.position)}</Text>
            <Controls size={56} />
            <Text style={st.t}>{time(p.duration)}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function TabBtn({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: on ? "rgba(255,255,255,0.16)" : "transparent" }}>
      <Text style={{ color: on ? C.text : C.dim, fontWeight: "700", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  bar: { backgroundColor: C.bar, borderTopWidth: 1, borderColor: C.line },
  mini: { backgroundColor: C.surface, marginHorizontal: 8, marginBottom: 6, borderRadius: 10, overflow: "hidden" },
  lyric: { color: C.text, fontWeight: "800", textAlign: "right", writingDirection: "rtl", marginBottom: 14 },
  t: { color: C.dim, fontSize: 12 },
});
