import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { videoSource } from "./api";
import { getPlayer, next, videoPosition } from "./player";
import { settings } from "./store";
import { thumb } from "./yt/yt.js";

/** Android: expo-video, keeps playing in the background with a media notification. */
export default function VideoPane({ id }: { id: string }) {
  const height = settings.use().videoHeight;
  const [uri, setUri] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const player = useVideoPlayer(null, (p) => {
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
    p.timeUpdateEventInterval = 1;
  });

  useEffect(() => {
    let live = true;
    setUri(null);
    setErr("");
    videoSource(id, height).then((u) => live && setUri(u)).catch((e) => live && setErr(e.message));
    return () => {
      live = false;
    };
  }, [id, height]);

  useEffect(() => {
    if (!uri) return;
    const t = getPlayer().track;
    const start = getPlayer().position;
    player.replaceAsync({
      uri,
      metadata: t ? { title: t.title, artist: t.author, artwork: thumb(t.id, "medium") } : undefined,
    }).then(() => {
      if (start > 1) player.currentTime = start;
      player.play();
    });
    const a = player.addListener("timeUpdate", (e) => videoPosition(e.currentTime, player.playing));
    const b = player.addListener("playToEnd", () => next(true));
    return () => {
      a.remove();
      b.remove();
    };
  }, [uri]);

  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000", justifyContent: "center" }}>
      {uri ? (
        <VideoView player={player} style={{ width: "100%", height: "100%" }} nativeControls fullscreenOptions={{ enable: true }} />
      ) : err ? (
        <Text style={{ color: "#f88", textAlign: "center" }}>{err}</Text>
      ) : (
        <ActivityIndicator color="#fff" />
      )}
    </View>
  );
}
