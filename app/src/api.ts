import { Platform } from "react-native";
import * as yt from "./yt/yt.js";
import { settings, type Track } from "./store";

export type VideoChoice = { height: number; fps: number; container: string; size: number };
export type Info = Track & { audio: { low: number; high: number }; video: VideoChoice[] };

/** The web and Windows versions ask the engine on this device (desktop/engine.js), at the
 *  page's own address; Android talks to YouTube itself unless an address is set. */
export function viaServer() {
  return Platform.OS === "web" || !!settings.get().server.trim();
}

function base() {
  return Platform.OS === "web" ? "" : settings.get().server.trim().replace(/\/+$/, "");
}

function withKey(path: string) {
  const k = settings.get().key;
  return `${base()}${path}${k ? `${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(k)}` : ""}`;
}

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(withKey(path), init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `خطأ ${r.status}`);
  return j as T;
}

// Direct mode keeps the full info (with stream URLs) for ~6 h.
const raw = new Map<string, any>();
async function rawInfo(id: string) {
  const c = raw.get(id);
  if (c && c.expires > Date.now()) return c;
  const i = await yt.info(id);
  raw.set(id, i);
  return i;
}

export async function search(q: string): Promise<Track[]> {
  if (viaServer()) return getJson(`/api/search?q=${encodeURIComponent(q)}`);
  return yt.search(q);
}

export type Playlist = yt.YtPlaylist;

/** Small in-memory cache so moving between pages costs no data. */
const memo = new Map<string, { at: number; v: Promise<any> }>();
function cached<T>(key: string, ttl: number, f: () => Promise<T>): Promise<T> {
  const c = memo.get(key);
  if (c && Date.now() - c.at < ttl) return c.v;
  const v = f();
  memo.set(key, { at: Date.now(), v });
  v.catch(() => memo.delete(key));
  return v;
}

export function radio(id: string): Promise<Track[]> {
  return cached(`r:${id}`, 30 * 60e3, () => (viaServer() ? getJson(`/api/radio?id=${id}`) : yt.radio(id)));
}

export function searchPlaylists(q: string): Promise<Playlist[]> {
  return cached(`ps:${q}`, 60 * 60e3, () =>
    viaServer() ? getJson(`/api/playlists?q=${encodeURIComponent(q)}`) : yt.searchPlaylists(q));
}

export function playlist(id: string): Promise<{ id: string; title: string; author: string; tracks: Track[] }> {
  return cached(`p:${id}`, 30 * 60e3, () => (viaServer() ? getJson(`/api/playlist?id=${id}`) : yt.playlist(id)));
}

export function searchCached(q: string): Promise<Track[]> {
  return cached(`s:${q}`, 30 * 60e3, () => search(q));
}

export type LyricLine = { t: number; text: string };
/** Timed lyrics from LRCLIB (a few KB). null when none are found. */
export function lyrics(t: Track): Promise<{ synced: LyricLine[] | null; plain: string } | null> {
  return cached(`l:${t.id}`, 24 * 3600e3, async () => {
    const { artist, title } = splitTitle(t);
    const qs = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    let r = await fetch(`https://lrclib.net/api/get?${qs({ artist_name: artist, track_name: title, duration: String(t.duration) })}`);
    let j: any = r.ok ? await r.json() : null;
    if (!j) {
      r = await fetch(`https://lrclib.net/api/search?${qs({ track_name: title, artist_name: artist })}`);
      const list: any[] = r.ok ? await r.json() : [];
      j = list.find((x) => Math.abs((x.duration || 0) - t.duration) < 8 && (x.syncedLyrics || x.plainLyrics)) || null;
    }
    if (!j) return null;
    const synced = j.syncedLyrics
      ? String(j.syncedLyrics).split("\n").map((l) => {
          const m = /^\[(\d+):(\d+(?:\.\d+)?)\]\s?(.*)$/.exec(l);
          return m ? { t: Number(m[1]) * 60 + Number(m[2]), text: m[3] } : null;
        }).filter(Boolean) as LyricLine[]
      : null;
    return { synced, plain: j.plainLyrics || "" };
  });
}

/** "Artist - Song (Official Video)" -> { artist, title } for lyric lookups. */
export function splitTitle(t: Track) {
  const clean = t.title
    .replace(/\s*[\(\[][^\)\]]*(official|video|lyric|audio|clip|music|كليب|فيديو|كلمات|حصري|HD|4K)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*\|.*$/, "")
    .trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  return { artist: t.author.replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim(), title: clean };
}

export async function getInfo(id: string): Promise<Info> {
  if (viaServer()) return getJson(`/api/info?id=${id}`);
  const i = await rawInfo(id);
  return {
    id: i.id, title: i.title, author: i.author, duration: i.duration,
    audio: { low: yt.pickAudio(i, "low")?.size || 0, high: yt.pickAudio(i, "high")?.size || 0 },
    video: yt.videoChoices(i).map((c: any) => ({ height: c.height, fps: c.fps, container: c.container, size: c.size })),
  };
}

export async function audioSource(id: string): Promise<{ uri: string; headers?: Record<string, string> }> {
  const q = settings.get().audio;
  if (viaServer()) return { uri: withKey(`/api/audio?id=${id}&q=${q}`) };
  const a = yt.pickAudio(await rawInfo(id), q);
  if (!a) throw new Error("لا يوجد صوت");
  return { uri: a.url, headers: yt.MEDIA_HEADERS };
}

/** An HLS playlist with a single quality, so the player can't use more data on its own. */
export async function videoSource(id: string, height: number): Promise<string> {
  if (viaServer()) return withKey(`/api/hls?id=${id}&h=${height}`);
  const i = await rawInfo(id);
  if (!i.hls) throw new Error("لا يوجد فيديو");
  const master = await (await fetch(i.hls, { headers: yt.MEDIA_HEADERS })).text();
  const { text } = yt.singleVariantMaster(master, height);
  const { File, Paths } = await import("expo-file-system");
  const f = new File(Paths.cache, `v-${id}-${height}.m3u8`);
  if (f.exists) f.delete();
  f.create();
  f.write(text);
  return f.uri;
}

/** For downloads in direct mode: the exact files to fetch and merge. */
export async function downloadParts(id: string, kind: "audio" | "video", opt: { quality?: "low" | "high"; height?: number }) {
  const i = await rawInfo(id);
  if (kind === "audio") {
    const a = yt.pickAudio(i, opt.quality || "high");
    return { parts: [{ url: a.url, size: a.size }], container: "m4a", headers: yt.MEDIA_HEADERS };
  }
  const c = yt.videoChoices(i).find((x: any) => x.height === opt.height) || yt.videoChoices(i).at(-1);
  return {
    parts: [{ url: c.video.url, size: c.video.size }, { url: c.audio.url, size: c.audio.size }],
    container: c.container as string,
    headers: yt.MEDIA_HEADERS,
  };
}

/** Downloads through the engine. It either saves the file on this device (`saved`) or
 *  leaves it for the browser to fetch (`url`). */
export async function serverDownload(
  id: string, kind: "audio" | "video", opt: { quality?: "low" | "high"; height?: number },
  onProgress: (p: number, merging: boolean) => void,
): Promise<{ saved?: string; url: string }> {
  const { id: job } = await getJson<{ id: string }>("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, kind, ...opt }),
  });
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const s = await getJson<{ status: string; done: number; total: number; error?: string; saved?: string }>(`/api/jobs/${job}`);
    if (s.status === "error") throw new Error(s.error || "فشل التنزيل");
    onProgress(s.total ? s.done / s.total : 0, s.status === "merging");
    if (s.status === "ready") return { saved: s.saved, url: withKey(s.saved ? savedPath(s.saved) : `/api/jobs/${job}/file`) };
  }
}

const savedPath = (name: string) => `/api/file?name=${encodeURIComponent(name)}`;
const savedName = (uri: string) => new URLSearchParams(uri.split("?")[1]).get("name") || "";

/** Which of these saved files are gone from the downloads folder. */
export async function missingFiles(uris: string[]): Promise<string[]> {
  const have = new Set(await getJson<string[]>("/api/files"));
  return uris.filter((u) => !have.has(savedName(u)));
}
export const revealFile = (uri: string) => getJson(`/api/reveal?name=${encodeURIComponent(savedName(uri))}`, { method: "POST" });

export const thumb = yt.thumb;

export function mb(bytes: number) {
  if (!bytes) return "";
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB`;
}

export function time(s: number) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
