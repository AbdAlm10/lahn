import { Platform } from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useSyncExternalStore } from "react";
import { audioSource, radio } from "./api";
import { addHistory, settings, type Track } from "./store";
import { setLive, sound } from "./ui/light";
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
  /** Full-screen "Now playing", and what is open beside the picture there. */
  expanded: boolean;
  panel: "lyrics" | "queue" | "none";
};

let state: State = { track: null, queue: [], playing: false, loading: false, position: 0, duration: 0, error: "", video: false, local: false, shuffle: false, repeat: "off", expanded: false, panel: "lyrics" };
const subs = new Set<() => void>();
function set(p: Partial<State>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
export function usePlayer() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => state);
}
/** One value of the player: the component re-renders only when that value changes (the
 *  position alone changes twice a second). */
export function usePlayerValue<T extends string | number | boolean | null | undefined | Track>(pick: (s: State) => T): T {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => pick(state), () => pick(state));
}
export const getPlayer = () => state;

/** While the video shows, it is what plays: the pane hands over its controls. */
type VideoControls = { toggle: () => void; seek: (sec: number) => void; volume: (v: number) => void };
let videoControls: VideoControls | null = null;
export function attachVideo(c: VideoControls | null) {
  videoControls = c;
  c?.volume(settings.get().volume);
}

let player: AudioPlayer | null = null;
let modeSet = false;
let loadToken = 0;

function ensure() {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 500 });
  if (canListen) (player as any).addListener("audioSampleUpdate", (s: any) => sound(s.channels[0].frames, player?.volume ?? 1));
  player.addListener("playbackStatusUpdate", (s: any) => {
    if (state.video) return; // the video reports for itself
    set({
      playing: !!s.playing,
      position: s.currentTime || 0,
      duration: s.duration || state.duration,
      loading: state.loading && !s.isLoaded && !s.error ? true : !!s.isBuffering && !s.playing,
      ...(s.error ? { error: "تعذّر تشغيل هذا المقطع، جرّب غيره" } : null),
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

// The light follows the sound. Safari is left out: there, listening in would stop the
// music when the phone locks.
const canListen = Platform.OS === "web" && !/Apple/.test(navigator.vendor);
function applySettings() {
  const { light, volume } = settings.get();
  setLive(light === "live");
  if (!player || Platform.OS !== "web") return;
  if (canListen) (player as any).setAudioSamplingEnabled(light === "live");
  if (canListen || volume < 1) player.volume = volume;
}
settings.ready.then(applySettings);

export function setLight(light: "live" | "calm" | "off") {
  settings.set((s) => ({ ...s, light }));
  applySettings();
}
export function setVolume(volume: number) {
  volume = Math.min(1, Math.max(0, volume));
  settings.set((s) => ({ ...s, volume }));
  if (player) player.volume = volume;
  videoControls?.volume(volume);
}
let loud = 1;
export function toggleMute() {
  const v = settings.get().volume;
  if (v) loud = v;
  setVolume(v ? 0 : loud);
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
  const alone = !queue && !localUri;
  if (alone) queue = [t];
  const token = ++loadToken;
  await audioMode();
  const p = ensure();
  set({ track: t, queue: queue ?? state.queue, loading: true, error: "", position: 0, duration: t.duration, local: !!localUri, video: localUri ? false : state.video });
  // Only now: a radio already in memory answers at once, and the line above would erase it.
  if (alone) radio(t.id).then((r) => {
    if (token === loadToken) set({ queue: [t, ...r.filter((x) => x.id !== t.id)] });
  }).catch(() => {});
  addHistory({ id: t.id, title: t.title, author: t.author, duration: t.duration });
  try {
    const src = localUri ? { uri: localUri } : await audioSource(t.id);
    if (token !== loadToken) return;
    if (state.video) {
      set({ loading: false }); // the video pane plays it
      return;
    }
    p.replace(src);
    applySettings(); // a new source is a new audio element on the web
    p.play();
    lockScreen(t);
  } catch (e: any) {
    if (token === loadToken) set({ loading: false, error: e?.message || "تعذر التشغيل" });
  }
}

export function toggle() {
  if (!state.track) return;
  if (state.video && videoControls) return videoControls.toggle();
  if (!player) return;
  state.playing ? player.pause() : player.play();
}

export function seek(sec: number) {
  sec = Math.min(Math.max(0, sec), state.duration || sec);
  if (state.video && videoControls) videoControls.seek(sec);
  else player?.seekTo(sec);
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
export const setShuffle = (on: boolean) => set({ shuffle: on });
export const cycleRepeat = () => set({ repeat: state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off" });
export function setExpanded(on: boolean, panel?: State["panel"]) {
  set({ expanded: on, ...(panel ? { panel } : null) });
  if (!on) setVideo(false); // nothing to look at any more: keep only the sound
}
export const setPanel = (panel: State["panel"]) => set({ panel });

export function prev() {
  if (state.position > 5) return seek(0);
  const i = state.queue.findIndex((x) => x.id === state.track?.id);
  const n = state.queue[i - 1];
  if (n) play(n, state.queue, (n as any).uri);
}

/** Switch between sound only (cheap) and the video. Keeps the position. */
export function setVideo(on: boolean) {
  if (on === state.video || !state.track) return;
  if (on) {
    const at = player?.currentTime || state.position;
    player?.pause();
    set({ video: true, position: at, loading: true, error: "" });
  } else {
    const at = state.position;
    set({ video: false });
    play(state.track, state.queue).then(() => seek(at));
  }
}

/** The video pane reports its position back so sound-only resumes there. */
export function videoPosition(sec: number, playing: boolean, loading = false) {
  set({ position: sec, playing, loading });
}
