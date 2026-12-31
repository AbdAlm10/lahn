import { useEffect, useRef, useState } from "react";
import { videoSource } from "./api";
import { attachVideo, getPlayer, next, videoPosition } from "./player";
import { settings } from "./store";
import { setVideo } from "./ui/light";
import { toggleFull } from "./ui/full";

/** The picture only: the player bar controls it, and its frames light the room. */
export default function VideoPane({ id }: { id: string }) {
  const height = settings.use().videoHeight;
  const ref = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let hls: any;
    let live = true;
    const v = ref.current!;
    const start = getPlayer().position;
    setErr("");
    const go = () => {
      if (start > 1) v.currentTime = start;
      v.play().catch(() => {});
    };
    const fail = (m: string) => {
      if (!live) return;
      setErr(m);
      videoPosition(v.currentTime, false);
    };
    videoSource(id, height)
      .then(async (src) => {
        // Safari plays HLS itself; everywhere else hls.js does (its own file, loaded once).
        if (/Apple/.test(navigator.vendor)) {
          v.src = src;
          v.addEventListener("loadedmetadata", go, { once: true });
          return;
        }
        const { default: Hls } = await import("hls.js/light");
        if (!live) return;
        hls = new Hls({ maxBufferLength: 30 });
        hls.loadSource(src);
        hls.attachMedia(v);
        hls.on(Hls.Events.MANIFEST_PARSED, go);
        hls.on(Hls.Events.ERROR, (_: unknown, d: any) => d.fatal && fail("تعذّر تشغيل الفيديو. جرّب جودة أخرى أو ارجع إلى الصوت."));
      })
      .catch((e) => fail(e.message));
    const report = () => videoPosition(v.currentTime, !v.paused, !v.paused && v.readyState < 3);
    const events = ["timeupdate", "play", "pause", "waiting", "playing", "seeked"];
    events.forEach((e) => v.addEventListener(e, report));
    const onEnd = () => next(true);
    v.addEventListener("ended", onEnd);
    setVideo(v);
    attachVideo({
      toggle: () => (v.paused ? v.play().catch(() => {}) : v.pause()),
      seek: (sec) => (v.currentTime = sec),
      volume: (x) => (v.volume = x),
    });
    return () => {
      live = false;
      events.forEach((e) => v.removeEventListener(e, report));
      v.removeEventListener("ended", onEnd);
      setVideo(null);
      attachVideo(null);
      hls?.destroy();
      v.removeAttribute("src");
      v.load();
    };
  }, [id, height]);

  return (
    <div style={{ width: "100%", aspectRatio: "16 / 9", background: "#000", position: "relative", borderRadius: "inherit", overflow: "hidden" }}>
      <video ref={ref} playsInline style={{ width: "100%", height: "100%", display: "block" }}
        onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play().catch(() => {}) : e.currentTarget.pause())} onDoubleClick={toggleFull} />
      {err ? <div role="alert" style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.7)", color: "#ff9a8f", display: "grid", placeItems: "center", textAlign: "center", padding: 24, font: '500 15px "Readex Pro"', direction: "rtl" }}>{err}</div> : null}
    </div>
  );
}
