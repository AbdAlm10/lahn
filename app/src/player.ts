import { Platform } from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useSyncExternalStore } from "react";
import { audioSource, radio } from "./api";
import { addHistory, type Track } from "./store";
import { thumb } from "./yt/yt.js";

type State = {
  track: Track | null;
  queue: Track[];
  playing: boolean;
  loading: boolean;
  position: number;
  duration: number;
  error: string;
  /** Showing the video instead of only the sound. */
  video: boolean;
  /** A local file (downloaded) is playing. */
  local: boolean;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  /** Full-screen "Now playing". */
  expanded: boolean;
};

let state: State = { track: null, queue: [], playing: false, loading: false, position: 0, duration: 0, error: "", video: false, local: false, shuffle: false, repeat: "off", expanded: false };
const subs = new Set<() => void>();
function set(p: Partial<State>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
export function usePlayer() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);
}
export const getPlayer = () => state;

let player: AudioPlayer | null = null;
let modeSet = false;
let loadToken = 0;

function ensure() {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 500 });
  player.addListener("playbackStatusUpdate", (s: any) => {
    set({
      playing: !!s.playing,
      position: s.currentTime || 0,
      duration: s.duration || state.duration,
      loading: state.loading && !s.isLoaded ? true : !!s.isBuffering && !s.playing,
    });
    if (s.didJustFinish) {
      if (state.repeat === "one") {
        player?.seekTo(0);
        player?.play();
      } else next(true);
    }
  });
  return player;
}

async function audioMode() {
  if (modeSet) return;
  modeSet = true;
  // Keeps playing with the screen off and the app in the background.
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" }).catch(() => {});
}

function lockScreen(t: Track) {
  const meta = { title: t.title, artist: t.author, artworkUrl: thumb(t.id, "medium") };
  try {
    (player as any)?.setActiveForLockScreen?.(true, meta, { showSeekForward: true, showSeekBackward: true });
  } catch {}
  if (Platform.OS === "web" && typeof navigator !== "undefined" && "mediaSession" in navigator) {
    const ms = (navigator as any).mediaSession;
    ms.metadata = new (window as any).MediaMetadata({ title: t.title, artist: t.author, artwork: [{ src: meta.artworkUrl, sizes: "320x180", type: "image/jpeg" }] });
    ms.setActionHandler("play", () => player?.play());
    ms.setActionHandler("pause", () => player?.pause());
    ms.setActionHandler("nexttrack", () => next());
    ms.setActionHandler("previoustrack", () => prev());
  }
}

/** Play a track. Without a queue, YouTube's radio for it becomes the queue. */
export async function play(t: Track, queue?: Track[], localUri?: string) {
  if (!queue && !localUri) {
    queue = [t];
    radio(t.id).then((r) => {
      if (state.track?.id === t.id) set({ queue: [t, ...r.filter((x) => x.id !== t.id)] });
    }).catch(() => {});
  }
  const token = ++loadToken;
  await audioMode();
  const p = ensure();
  set({ track: t, queue: queue ?? state.queue, loading: true, error: "", position: 0, duration: t.duration, local: !!localUri, video: localUri ? false : state.video });
  addHistory({ id: t.id, title: t.title, author: t.author, duration: t.duration });
  try {
    const src = localUri ? { uri: localUri } : await audioSource(t.id);
    if (token !== loadToken) return;
    if (state.video) {
      set({ loading: false }); // the video pane plays it
      return;
    }
    p.replace(src);
    p.play();
    lockScreen(t);
  } catch (e: any) {
    if (token === loadToken) set({ loading: false, error: e?.message || "تعذر التشغيل" });
  }
}

export function toggle() {
  if (!player || !state.track) return;
  state.playing ? player.pause() : player.play();
}

export function seek(sec: number) {
  player?.seekTo(sec);
  set({ position: sec });
}

export function next(auto = false) {
  const q = state.queue;
  const i = q.findIndex((x) => x.id === state.track?.id);
  let n = state.shuffle && q.length > 2 ? q.filter((x) => x.id !== state.track?.id)[Math.floor(Math.random() * (q.length - 1))] : q[i + 1];
  if (!n && state.repeat === "all") n = q[0];
  if (n) return play(n, q, (n as any).uri);
  // End of the list: carry on with the radio of the last song, like YouTube Music.
  if (auto && state.track && !state.local) {
    const last = state.track;
    radio(last.id).then((r) => {
      const fresh = r.filter((x) => !q.some((y) => y.id === x.id));
      if (fresh.length && state.track?.id === last.id) play(fresh[0], [...q, ...fresh]);
    }).catch(() => {});
  }
}

export function playAt(t: Track) {
  play(t, state.queue, (t as any).uri);
}

export const setQueue = (q: Track[]) => set({ queue: q });
export const setShuffle =(on: boolean) => set({ shuffle: on });
export const cycleRepeat = () => set({ repeat: state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off" });
export const setExpanded = (on: boolean) => set({ expanded: on });

export function prev() {
  if (state.position > 5) return seek(0);
  const i = state.queue.findIndex((x) => x.id === state.track?.id);
  const n = state.queue[i - 1];
  if (n) play(n, state.queue, (n as any).uri);
}

/** Switch between sound only (cheap) and the video. Keeps the position. */
export function setVideo(on: boolean) {
  if (on === state.video || !state.track) return;
  const at = player?.currentTime || state.position;
  if (on) {
    player?.pause();
    set({ video: true, position: at });
  } else {
    set({ video: false });
    play(state.track).then(() => player?.seekTo(at));
  }
}

/** The video pane reports its position back so sound-only resumes there. */
export function videoPosition(sec: number, playing: boolean) {
  set({ position: sec, playing });
}
