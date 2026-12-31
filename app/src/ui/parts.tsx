import { useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { thumb, time, type Playlist } from "../api";
import { play, toggle, usePlayerValue } from "../player";
import { liked, toggleLike, type Track } from "../store";
import { go } from "./nav";
import Icon, { type IconName } from "./Icon";
import { Text } from "./Text";
import { C, R, css, data } from "./theme";

export const isWeb = Platform.OS === "web";
/** The Windows app: its window buttons sit over the top right corner. */
export const desktop = isWeb && "sadaDesktop" in window;
export function useWide() {
  return useWindowDimensions().width >= 900;
}
/** Side margin of the page's content. */
export const useGutter = () => (useWide() ? 28 : 16);

/** The sharpest picture a video has (old ones have no 720p one). */
function useSharp(id: string, on: boolean) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    setUrl("");
    if (!on) return;
    let live = true;
    const u = `https://i.ytimg.com/vi/${id}/hq720.jpg`;
    Image.getSize(u, (w) => live && w > 320 && setUrl(u), () => {});
    return () => {
      live = false;
    };
  }, [id, on]);
  return url;
}

/** A video's picture. Square like an album cover, or `ratio` 16/9 for the whole frame. */
export function Art({ id, size, ratio = 1, round = R.art, big }: { id: string; size: number; ratio?: number; round?: number; big?: boolean }) {
  const wide = useWide();
  const sharp = useSharp(id, !!big);
  const w = size * ratio;
  const full = (size * 16) / 9 + 2; // every picture is drawn 16:9, which also crops YouTube's black bars
  const img = { position: "absolute" as const, top: -0.5, left: -(full - w) / 2, width: full, height: size + 1 };
  return (
    <View style={{ width: w, height: size, borderRadius: round, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.05)" }}>
      <Image source={{ uri: thumb(id, big ? "large" : size > 64 || wide ? "medium" : "small") }} style={img} resizeMode="cover" />
      {sharp ? <Image source={{ uri: sharp }} style={img} resizeMode="cover" /> : null}
    </View>
  );
}

export function Hover({ children, style, onPress, onLongPress, label, ...rest }: { children: ReactNode; style?: any; onPress?: () => void; onLongPress?: () => void; label?: string }) {
  const [h, setH] = useState(false);
  return (
    <Pressable
      {...data("press")}
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      onHoverIn={() => setH(true)}
      onHoverOut={() => setH(false)}
      style={({ pressed }) => [style, (h || pressed) && { backgroundColor: C.hover }]}>
      {children}
    </Pressable>
  );
}

export function IconBtn({ name, label, onPress, size = 20, color = C.text, on, style }: { name: IconName; label: string; onPress?: () => void; size?: number; color?: string; on?: boolean; style?: any }) {
  const box = Math.max(38, size + 16);
  return (
    <Hover onPress={onPress} label={label} {...(isWeb ? ({ "aria-pressed": on } as any) : null)}
      style={[{ width: box, height: box, borderRadius: R.pill, alignItems: "center", justifyContent: "center" }, style]}>
      <Icon name={name} size={size} color={on ? C.accent : color} />
    </Hover>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Hover onPress={onPress} style={[s.chip, on && { backgroundColor: C.chipOn }]}>
      <Text style={[s.chipText, on && { color: C.bg }]}>{label}</Text>
    </Hover>
  );
}

/** Several choices, one of them on. */
export function Seg<T extends string | number>({ value, options, onChange, small }: { value: T; options: [T, string][]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", alignSelf: "flex-end", gap: 2, padding: 4, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.3)" }}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} onPress={() => onChange(v)} accessibilityRole="button" {...data("press")} {...(isWeb ? ({ "aria-pressed": value === v } as any) : null)}
          style={{ paddingHorizontal: small ? 12 : 16, paddingVertical: small ? 5 : 8, borderRadius: 14, backgroundColor: value === v ? C.chipOn : "transparent" }}>
          <Text style={{ color: value === v ? C.bg : C.dim, fontWeight: "600", fontSize: small ? 12.5 : 13.5 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Pill({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" {...data("press")}
      style={{ flexDirection: "row-reverse", alignItems: "center", gap: 9, height: 46, paddingHorizontal: 22, borderRadius: R.pill, backgroundColor: primary ? C.text : C.chip }}>
      <Icon name={icon} color={primary ? C.bg : C.text} size={18} />
      <Text style={{ color: primary ? C.bg : C.text, fontWeight: "600", fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

/** A line you drag: position or volume. Left to right, like every media player. */
export function Slider({ value, max, onChange, label, text, live, height = 4, color = C.text }: {
  value: number; max: number; onChange: (v: number) => void; label: string; text?: (v: number) => string;
  /** Report while dragging, not only at the end. */
  live?: boolean; height?: number; color?: string;
}) {
  const [w, setW] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const from = useRef({ x: 0, page: 0 });
  const at = (x: number) => Math.min(1, Math.max(0, x / w)) * max;
  const v = drag ?? value;
  const pct = max ? Math.min(1, v / max) * 100 : 0;
  const active = over || drag != null;
  const move = (x: number) => {
    setDrag(at(x));
    if (live) onChange(at(x));
  };
  const web: any = isWeb
    ? {
        role: "slider", tabIndex: 0, "aria-label": label, "aria-valuemin": 0, "aria-valuemax": Math.round(max * 100) / 100, "aria-valuenow": Math.round(v * 100) / 100, "aria-valuetext": text?.(v),
        onMouseEnter: () => setOver(true), onMouseLeave: () => setOver(false), onMouseUp: (e: any) => { const el = e.currentTarget; setTimeout(() => el.blur()); },
        onKeyDown: (e: any) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          e.stopPropagation();
          onChange(Math.min(max, Math.max(0, value + (d * max) / 20)));
        },
      }
    : { accessibilityRole: "adjustable", accessibilityLabel: label };
  return (
    <View {...web} {...data("nodrag")} onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => max > 0}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        from.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
        move(e.nativeEvent.locationX);
      }}
      onResponderMove={(e) => move(from.current.x + e.nativeEvent.pageX - from.current.page)}
      onResponderRelease={(e) => {
        onChange(at(from.current.x + e.nativeEvent.pageX - from.current.page));
        setDrag(null);
      }}
      onResponderTerminate={() => setDrag(null)}
      style={[{ height: 20, flex: 1, justifyContent: "center", borderRadius: 10 }, css({ cursor: "pointer", touchAction: "none" })]}>
      <View pointerEvents="none" style={{ height, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: height, justifyContent: "center" }}>
        <View style={{ height, width: `${pct}%`, backgroundColor: color, borderRadius: height }} />
        <View style={[{ position: "absolute", left: `${pct}%`, width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: C.text, transform: [{ scale: active ? 1 : 0 }] }, css({ transition: "transform .15s ease-out" })]} />
      </View>
      {drag != null && text ? (
        <View pointerEvents="none" style={{ position: "absolute", bottom: 22, left: `${pct}%`, width: 80, marginLeft: -40, alignItems: "center" }}>
          <Text style={{ color: C.text, fontSize: 12, fontWeight: "600", backgroundColor: C.solid, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: "hidden" }}>{text(v)}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function Like({ t, size = 19 }: { t: Track; size?: number }) {
  const on = liked.use().some((x) => x.id === t.id);
  return <IconBtn name={on ? "heartOn" : "heart"} label={on ? "إزالة من أغاني أعجبتني" : "أعجبتني"} size={size} on={on} color={C.dim} onPress={() => toggleLike(t)} />;
}

/** One song in a list: art, title, artist, length, actions. */
export function SongRow({ t, list, onMore, index, right }: { t: Track & { uri?: string }; list: Track[]; onMore?: (t: Track) => void; index?: number; right?: ReactNode }) {
  const cur = usePlayerValue((p) => p.track?.id === t.id);
  const wide = useWide();
  return (
    <View style={{ flexDirection: "row-reverse", alignItems: "center" }}>
      <Hover style={[s.row, { flex: 1 }]} onPress={() => (cur ? toggle() : play(t, list, t.uri))} onLongPress={() => onMore?.(t)}>
        {index != null && wide ? <Text style={s.index}>{index + 1}</Text> : null}
        <Art id={t.id} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={[s.title, cur && { color: C.accent }]} numberOfLines={wide ? 1 : 2}>{t.title}</Text>
          <Text style={s.sub} numberOfLines={1}>{t.author}</Text>
        </View>
        {t.duration ? <Text style={s.len}>{time(t.duration)}</Text> : null}
      </Hover>
      {wide && !right ? <Like t={t} size={18} /> : null}
      {right}
      {onMore ? <IconBtn name="more" label="خيارات الأغنية" color={C.dim} onPress={() => onMore(t)} /> : null}
    </View>
  );
}

/** A picture in a shelf, in its real 16:9. On hover its own colours light the space around it. */
export function Card({ id, title, sub, onPress, width }: { id: string; title: string; sub?: string; onPress: () => void; width?: number }) {
  const wide = useWide();
  const w = width ?? (wide ? 248 : 208);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} {...data("card", "press")} style={{ width: w }}>
      <View>
        {isWeb && wide ? (
          <Image {...data("lit")} source={{ uri: thumb(id, "medium") }} blurRadius={26} resizeMode="cover"
            style={{ position: "absolute", top: 10, left: 0, width: w, height: (w * 9) / 16 }} />
        ) : null}
        <Art id={id} size={(w * 9) / 16} ratio={16 / 9} round={R.card} />
        {isWeb && wide ? (
          <View {...data("go")} style={{ position: "absolute", left: 10, bottom: 10, width: 42, height: 42, borderRadius: 21, backgroundColor: C.text, alignItems: "center", justifyContent: "center" }}>
            <Icon name="play" color={C.bg} size={18} />
          </View>
        ) : null}
      </View>
      <Text style={[s.title, { marginTop: 12 }]} numberOfLines={2}>{title}</Text>
      {sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}
    </Pressable>
  );
}

export function PlaylistCard({ p }: { p: Playlist }) {
  return (
    <Card id={p.cover} title={p.title} sub={p.count ? `${p.count} أغنية • ${p.author}` : p.author}
      onPress={() => go({ page: "playlist", id: p.id, title: p.title })} />
  );
}

/** A titled row that scrolls sideways, with arrows on wide screens. */
export function Shelf({ title, children, gap = 20 }: { title: string; children: ReactNode; gap?: number }) {
  const ref = useRef<any>(null);
  const x = useRef(0);
  const started = useRef(false);
  const wide = useWide();
  const gutter = useGutter();
  // Right-to-left: the shelf starts at its right end; the left arrow shows more.
  const by = (d: number) => {
    x.current = Math.max(0, x.current + d);
    ref.current?.scrollTo({ x: x.current, animated: true });
  };
  return (
    <View style={{ marginTop: 40 }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: gutter, marginBottom: 6 }}>
        <Text accessibilityRole="header" style={[s.h2, { flex: 1 }]}>{title}</Text>
        {wide ? (
          <View style={{ flexDirection: "row-reverse", gap: 2 }}>
            <IconBtn name="right" label="السابق" onPress={() => by(640)} color={C.dim} size={18} />
            <IconBtn name="left" label="المزيد" onPress={() => by(-640)} color={C.dim} size={18} />
          </View>
        ) : null}
      </View>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false}
        onScroll={(e) => (x.current = e.nativeEvent.contentOffset.x)} scrollEventThrottle={64}
        onContentSizeChange={() => {
          if (started.current) return;
          started.current = true;
          ref.current?.scrollToEnd({ animated: false });
        }}
        // Vertical room for the light around a hovered card.
        contentContainerStyle={{ gap, paddingHorizontal: gutter, paddingTop: 10, paddingBottom: 26, flexDirection: "row-reverse", flexGrow: 1 }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** Songs in columns of four rows, scrolling sideways. */
export function QuickPicks({ tracks, title = "اختيارات سريعة", onMore }: { tracks: Track[] | null; title?: string; onMore?: (t: Track) => void }) {
  const w = useWindowDimensions().width;
  const colW = Math.min(w - 48, 380);
  const cols: Track[][] = [];
  for (let i = 0; i < (tracks?.length ?? 0); i += 4) cols.push(tracks!.slice(i, i + 4));
  return (
    <Shelf key={tracks ? "ready" : "wait"} title={title} gap={12}>
      {tracks
        ? cols.map((col, i) => (
            <View key={i} style={{ width: colW }}>
              {col.map((t) => <SongRow key={t.id} t={t} list={tracks} onMore={onMore} right={<></>} />)}
            </View>
          ))
        : [0, 1, 2].map((i) => <View key={i} style={{ width: colW }}><RowsWait n={4} /></View>)}
    </Shelf>
  );
}

/** Grey shapes where content is about to be. */
export function Wait({ w, h, round = 6, style }: { w: number | string; h: number; round?: number; style?: any }) {
  return <View {...data("sk")} style={[{ width: w as any, height: h, borderRadius: round, backgroundColor: C.chip }, style]} />;
}
export function RowsWait({ n = 6 }: { n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={s.row}>
          <Wait w={48} h={48} round={R.art} />
          <View style={{ flex: 1, alignItems: "flex-end", gap: 8 }}>
            <Wait w={`${70 - (i % 3) * 12}%`} h={12} />
            <Wait w="32%" h={10} />
          </View>
        </View>
      ))}
    </>
  );
}
export function CardsWait() {
  const w = useWide() ? 248 : 208;
  return <>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ alignItems: "flex-end", gap: 10 }}><Wait w={w} h={(w * 9) / 16} round={R.card} /><Wait w={w * 0.7} h={12} /></View>)}</>;
}

/** Nothing here, or something failed: what it means and what to do. */
export function Empty({ text, hint, action, onAction }: { text: string; hint?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 72, paddingHorizontal: 24, gap: 8 }}>
      <Text style={{ color: C.text, textAlign: "center", fontSize: 18, fontWeight: "600" }}>{text}</Text>
      {hint ? <Text style={{ color: C.dim, textAlign: "center", fontSize: 14.5, lineHeight: 24, maxWidth: 420 }}>{hint}</Text> : null}
      {action && onAction ? <Hover onPress={onAction} style={[s.chip, { marginTop: 10 }]}><Text style={s.chipText}>{action}</Text></Hover> : null}
    </View>
  );
}

export const s = StyleSheet.create({
  chip: { paddingHorizontal: 17, height: 38, justifyContent: "center", borderRadius: R.pill, backgroundColor: C.chip },
  chipText: { color: C.text, fontSize: 14, fontWeight: "500" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 14, paddingHorizontal: 10, paddingVertical: 8, borderRadius: R.card },
  index: { color: C.faint, width: 24, textAlign: "center", fontSize: 13, fontVariant: ["tabular-nums"] },
  title: { color: C.text, fontSize: 14.5, lineHeight: 22, fontWeight: "500", textAlign: "right", writingDirection: "rtl" },
  sub: { color: C.dim, fontSize: 12.5, lineHeight: 19, textAlign: "right", writingDirection: "rtl" },
  len: { color: C.faint, fontSize: 12.5, minWidth: 40, textAlign: "center", fontVariant: ["tabular-nums"] },
  h1: { color: C.text, fontSize: 31, lineHeight: 48, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  h2: { color: C.text, fontSize: 21, lineHeight: 32, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
});
