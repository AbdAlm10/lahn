import { useRef, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { thumb, time, type Playlist } from "../api";
import { play, usePlayer } from "../player";
import { liked, toggleLike, type Track } from "../store";
import { go } from "./nav";
import Icon from "./Icon";
import { C, R } from "./theme";

export const isWeb = Platform.OS === "web";
export function useWide() {
  return useWindowDimensions().width >= 900;
}

/** A video's picture, cropped square like an album cover. */
export function Art({ id, size, round = R.art, big }: { id: string; size: number; round?: number; big?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: round, overflow: "hidden", backgroundColor: C.surface }}>
      <Image
        source={{ uri: thumb(id, big ? "large" : size > 64 ? "medium" : "small") }}
        style={{ width: (size * 16) / 9 + 2, height: size + 1, marginLeft: -((size * 16) / 9 - size) / 2 }}
        resizeMode="cover"
      />
    </View>
  );
}

export function Hover({ children, style, onPress, onLongPress }: { children: ReactNode; style?: any; onPress?: () => void; onLongPress?: () => void }) {
  const [h, setH] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onHoverIn={() => setH(true)}
      onHoverOut={() => setH(false)}
      style={({ pressed }) => [style, (h || pressed) && { backgroundColor: C.hover }]}>
      {children}
    </Pressable>
  );
}

export function IconBtn({ name, onPress, size = 22, color = C.text, style }: { name: any; onPress?: () => void; size?: number; color?: string; style?: any }) {
  return (
    <Hover onPress={onPress} style={[{ padding: 7, borderRadius: R.pill }, style]}>
      <Icon name={name} size={size} color={color} />
    </Hover>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: C.chipOn }]}>
      <Text style={[s.chipText, on && { color: C.bg }]}>{label}</Text>
    </Pressable>
  );
}

/** One song in a list, like ytm-rs's song rows: art, title, artist, length, actions. */
export function SongRow({ t, list, onMore, index }: { t: Track; list: Track[]; onMore?: (t: Track) => void; index?: number }) {
  const cur = usePlayer().track?.id === t.id;
  const wide = useWide();
  const likes = liked.use();
  const isLiked = likes.some((x) => x.id === t.id);
  return (
    <Hover style={s.row} onPress={() => play(t, list)} onLongPress={() => onMore?.(t)}>
      {index != null && wide ? <Text style={s.index}>{index + 1}</Text> : null}
      <Art id={t.id} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, cur && { color: C.accent }]} numberOfLines={2}>{t.title}</Text>
        <Text style={s.sub} numberOfLines={1}>{t.author}</Text>
      </View>
      {wide ? <IconBtn name={isLiked ? "heartOn" : "heart"} size={18} color={isLiked ? C.accent : C.faint} onPress={() => toggleLike(t)} /> : null}
      {t.duration ? <Text style={s.len}>{time(t.duration)}</Text> : null}
      {onMore ? <IconBtn name="more" size={20} color={C.dim} onPress={() => onMore(t)} /> : null}
    </Hover>
  );
}

/** A square card in a shelf. */
export function Card({ id, title, sub, onPress, size = 160, round }: { id: string; title: string; sub?: string; onPress: () => void; size?: number; round?: boolean }) {
  return (
    <Hover onPress={onPress} style={{ width: size, borderRadius: R.card, padding: 0 }}>
      <Art id={id} size={size} round={round ? size / 2 : R.card} />
      <Text style={[s.title, { marginTop: 8, fontSize: 14 }]} numberOfLines={2}>{title}</Text>
      {sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}
    </Hover>
  );
}

export function PlaylistCard({ p, size }: { p: Playlist; size?: number }) {
  return (
    <Card id={p.cover} title={p.title} sub={`${p.author}${p.count ? ` • ${p.count} أغنية` : ""}`} size={size}
      onPress={() => go({ page: "playlist", id: p.id, title: p.title })} />
  );
}

/** A titled row that scrolls sideways, with arrows on wide screens (ytm-rs shelves). */
export function Shelf({ title, strap, children }: { title: string; strap?: string; children: ReactNode }) {
  const ref = useRef<any>(null);
  const x = useRef(0);
  const started = useRef(false);
  const wide = useWide();
  // Right-to-left: the shelf starts at its right end; the left arrow shows more.
  const by = (d: number) => {
    x.current = Math.max(0, x.current + d);
    ref.current?.scrollTo({ x: x.current, animated: true });
  };
  return (
    <View style={{ marginTop: 26 }}>
      <View style={s.shelfHead}>
        <View style={{ flex: 1 }}>
          {strap ? <Text style={s.strap}>{strap}</Text> : null}
          <Text style={s.h2}>{title}</Text>
        </View>
        {wide ? (
          <View style={{ flexDirection: "row-reverse", gap: 4 }}>
            <IconBtn name="right" onPress={() => by(600)} color={C.dim} />
            <IconBtn name="left" onPress={() => by(-600)} color={C.dim} />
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
        contentContainerStyle={{ gap: 16, paddingHorizontal: wide ? 24 : 16, flexDirection: "row-reverse", flexGrow: 1 }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** ytm-rs "Quick picks": songs in columns of four rows, scrolling sideways. */
export function QuickPicks({ tracks, title = "اختيارات سريعة" }: { tracks: Track[]; title?: string }) {
  const wide = useWide();
  const w = useWindowDimensions().width;
  const colW = wide ? 340 : Math.min(w - 48, 340);
  const cols: Track[][] = [];
  for (let i = 0; i < tracks.length; i += 4) cols.push(tracks.slice(i, i + 4));
  return (
    <Shelf title={title}>
      {cols.map((col, i) => (
        <View key={i} style={{ width: colW }}>
          {col.map((t) => (
            <Hover key={t.id} style={s.pick} onPress={() => play(t, tracks)}>
              <Art id={t.id} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.title} numberOfLines={2}>{t.title}</Text>
                <Text style={s.sub} numberOfLines={1}>{t.author}{t.duration ? ` • ${time(t.duration)}` : ""}</Text>
              </View>
            </Hover>
          ))}
        </View>
      ))}
    </Shelf>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={{ color: C.faint, textAlign: "center", marginTop: 60, fontSize: 14 }}>{text}</Text>;
}

export const s = StyleSheet.create({
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 8, backgroundColor: C.chip },
  chipText: { color: C.text, fontSize: 13, fontWeight: "600" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 7, borderRadius: R.card },
  pick: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 8, paddingVertical: 6, borderRadius: R.card },
  index: { color: C.faint, width: 22, textAlign: "center", fontSize: 13 },
  title: { color: C.text, fontSize: 14, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  sub: { color: C.dim, fontSize: 12, textAlign: "right", marginTop: 2, writingDirection: "rtl" },
  len: { color: C.dim, fontSize: 12, minWidth: 40, textAlign: "center" },
  shelfHead: { flexDirection: "row-reverse", alignItems: "flex-end", paddingHorizontal: 24, marginBottom: 12 },
  strap: { color: C.dim, fontSize: 11, fontWeight: "700", textAlign: "right", letterSpacing: 0.5, marginBottom: 2 },
  h2: { color: C.text, fontSize: 22, fontWeight: "800", textAlign: "right" },
});
