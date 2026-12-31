import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from "react-native";
import { getInfo, mb, type Info } from "../api";
import { canDownload, startDownload, type Choice } from "../downloader";
import { getPlayer, play, setQueue } from "../player";
import { liked, toggleLike, type Track } from "../store";
import { go } from "./nav";
import { Art, Hover, IconBtn, s, useWide } from "./parts";
import Icon, { type IconName } from "./Icon";
import { Text } from "./Text";
import { C, R, css, data, glass } from "./theme";

function Item({ icon, label, right, onPress }: { icon: IconName; label: string; right?: string; onPress: () => void }) {
  return (
    <Hover onPress={onPress} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 14, paddingVertical: 11, paddingHorizontal: 14, borderRadius: R.card }}>
      <Icon name={icon} size={20} color={C.dim} />
      <Text style={[s.title, { flex: 1, fontWeight: "500" }]}>{label}</Text>
      {right ? <Text style={s.sub}>{right}</Text> : null}
    </Hover>
  );
}

/** The ⋮ menu of a song: radio, play next, like, and every download quality. */
export default function SongMenu({ track, onClose }: { track: Track; onClose: () => void }) {
  const wide = useWide();
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [dl, setDl] = useState(false);
  const isLiked = liked.use().some((x) => x.id === track.id);
  useEffect(() => {
    if (dl && !info) getInfo(track.id).then(setInfo).catch((e) => setErr(e.message));
  }, [dl]);
  const start = (c: Choice) => {
    startDownload(track, c);
    onClose();
    go({ page: "library", tab: "downloads" });
  };
  const playNext = () => {
    const p = getPlayer();
    const q = [...p.queue];
    const i = q.findIndex((x) => x.id === p.track?.id);
    q.splice(i + 1, 0, track);
    setQueue(q);
    onClose();
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: wide ? "center" : "flex-end", alignItems: "center" }} onPress={onClose}>
        <Pressable {...data("glass", "sheet")} onPress={() => {}} style={[glass, { width: wide ? 420 : "100%", borderRadius: R.panel, borderBottomLeftRadius: wide ? R.panel : 0, borderBottomRightRadius: wide ? R.panel : 0, padding: 10, paddingBottom: wide ? 10 : 28, maxHeight: "85%" }, css({ backgroundColor: "rgba(24,24,28,0.78)", cursor: "default" })]}>
          <View style={{ flexDirection: "row-reverse", gap: 12, alignItems: "center", padding: 10, borderBottomWidth: 1, borderColor: C.line, marginBottom: 6 }}>
            <Art id={track.id} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={2}>{track.title}</Text>
              <Text style={s.sub} numberOfLines={1}>{track.author}</Text>
            </View>
            <IconBtn name="close" label="إغلاق" size={16} color={C.dim} onPress={onClose} />
          </View>
          <ScrollView>
            {!dl ? (
              <>
                <Item icon="radio" label="راديو من هذه الأغنية" onPress={() => { play(track); onClose(); }} />
                {getPlayer().track ? <Item icon="queue" label="تشغيل التالي" onPress={playNext} /> : null}
                <Item icon={isLiked ? "heartOn" : "heart"} label={isLiked ? "إزالة من أغاني أعجبتني" : "أعجبتني"} onPress={() => { toggleLike(track); onClose(); }} />
                <Item icon="download" label="تنزيل" onPress={() => setDl(true)} />
              </>
            ) : !canDownload ? (
              <Text style={[s.sub, { padding: 12 }]}>التنزيل يعمل في التطبيق المثبّت (APK)</Text>
            ) : err ? (
              <Text style={[s.sub, { padding: 12, color: C.error }]}>{err}</Text>
            ) : !info ? (
              <ActivityIndicator color={C.accent} style={{ margin: 20 }} />
            ) : (
              <>
                <Text style={[s.sub, { paddingHorizontal: 12, paddingTop: 6, fontWeight: "700" }]}>صوت</Text>
                <Item icon="note" label="جودة عادية" right={mb(info.audio.low)} onPress={() => start({ kind: "audio", quality: "low" })} />
                <Item icon="note" label="جودة عالية" right={mb(info.audio.high)} onPress={() => start({ kind: "audio", quality: "high" })} />
                <Text style={[s.sub, { paddingHorizontal: 12, paddingTop: 10, fontWeight: "700" }]}>فيديو</Text>
                {info.video.map((v) => (
                  <Item key={v.height} icon="video" label={`${v.height}p${v.fps > 30 ? ` ${v.fps}fps` : ""}`} right={mb(v.size)}
                    onPress={() => start({ kind: "video", height: v.height })} />
                ))}
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
