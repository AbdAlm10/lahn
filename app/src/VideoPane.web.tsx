import { useEffect, useRef, useState } from "react";
import { videoSource } from "./api";
import { getPlayer, next, videoPosition } from "./player";
import { settings } from "./store";

// Safari (iPhone) plays HLS itself; other browsers get hls.js, loaded only when a
// video is first opened (about 170 KB once, then cached).
const HLS_JS = "https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.light.min.js";
let hlsLoad: Promise<any> | null = null;
function loadHls() {
  hlsLoad ??= new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = HLS_JS;
    s.onload = () => ok((window as any).Hls);
    s.onerror = fail;
    document.head.appendChild(s);
  });
  return hlsLoad;
}

export default function VideoPane({ id }: { id: string }) {
  const height = settings.use().videoHeight;
  const ref = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let hls: any;
    let live = true;
    const v = ref.current!;
    const start = getPlayer().position;
    const go = () => {
      if (start > 1) v.currentTime = start;
      v.play().catch(() => {});
    };
    videoSource(id, height)
      .then(async (src) => {
        if (!live) return;
        if (v.canPlayType("application/vnd.apple.mpegurl")) {
          v.src = src;
          v.addEventListener("loadedmetadata", go, { once: true });
        } else {
          const Hls = await loadHls();
          if (!live) return;
          hls = new Hls({ maxBufferLength: 30 });
          hls.loadSource(src);
          hls.attachMedia(v);
          hls.on(Hls.Events.MANIFEST_PARSED, go);
        }
      })
      .catch((e) => setErr(e.message));
    const onTime = () => videoPosition(v.currentTime, !v.paused);
    const onEnd = () => next(true);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("ended", onEnd);
    return () => {
      live = false;
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("ended", onEnd);
      hls?.destroy();
      v.removeAttribute("src");
      v.load();
    };
  }, [id, height]);

  return (
    <div style={{ width: "100%", aspectRatio: "16 / 9", background: "#000", position: "relative" }}>
      <video ref={ref} controls playsInline style={{ width: "100%", height: "100%" }} />
      {err ? <div style={{ position: "absolute", inset: 0, color: "#f88", display: "grid", placeItems: "center" }}>{err}</div> : null}
    </div>
  );
}
