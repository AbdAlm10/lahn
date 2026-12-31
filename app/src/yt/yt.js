// Direct YouTube InnerTube client, shared by the app (Android) and the server (web).
// Plain JS on purpose: Node imports this same file.
//
// Why these clients (measured 2026-12-09):
// - search: ANDROID_VR -> ~9 KB gzipped for 20 results (WEB is ~66 KB).
// - player: VISIONOS -> plain URLs for every format up to 4K, no signature
//   cipher and no PO token; range requests work. Mirrors yt-dlp's `visionos` client
//   (same choice ytm-rs makes in src/innertube.rs).
// - gl must never be "SY": YouTube answers 400 / an error page for it.

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const VR_VERSION = "1.73.21";
const VR_UA = `com.google.android.apps.youtube.vr.pico/${VR_VERSION} (Linux; U; Android 10; A8110 Build/QKQ1) gzip`;
const GL = "US";

export const MEDIA_HEADERS = { "User-Agent": UA };

let visitor = null; // { value, at, good }

async function getVisitor() {
  if (visitor && Date.now() - visitor.at < 6 * 3600e3) return visitor.value;
  const r = await fetch("https://www.youtube.com/sw.js_data", { headers: { "User-Agent": UA } });
  const txt = await r.text();
  const j = JSON.parse(txt.replace(/^\)\]\}'/, ""));
  const value = j?.[0]?.[2]?.[0]?.[0]?.[13] || "";
  visitor = { value, at: Date.now(), good: false };
  return value;
}

/** Start over with a new anonymous session (after YouTube refused this one's URLs). */
export function renewSession() {
  visitor = null;
}

// Measured 2026-12-31: about 3 sessions in 8 get URLs that answer 403 past the first MiB,
// for every video and for as long as the session lives. One byte from further in tells.
async function sessionWorks(inf) {
  const f = [...inf.audio, ...inf.video].find((x) => x.size > 2 * CHUNK);
  if (!f) return null; // too short to tell
  try {
    const r = await fetch(rangeUrl(f.url, f.size - 1, f.size - 1), { headers: MEDIA_HEADERS });
    return r.status !== 403;
  } catch {
    return null;
  }
}

function text(t) {
  if (!t) return "";
  if (t.simpleText) return t.simpleText;
  return (t.runs || []).map((r) => r.text).join("");
}

function parseLength(s) {
  if (!s) return 0;
  return s.split(":").reduce((a, p) => a * 60 + Number(p || 0), 0);
}

export function thumb(id, size = "small") {
  // default.jpg is ~4 KB: the list uses it to keep data use low.
  const name = size === "small" ? "default" : size === "medium" ? "mqdefault" : "hqdefault";
  return `https://i.ytimg.com/vi/${id}/${name}.jpg`;
}

// YouTube Music's own API (music.youtube.com) refuses Syria ("not available in your
// country": home, explore, song/album search, radio). Regular YouTube works, so
// everything here goes through it with the small ANDROID_VR client.
async function vr(endpoint, extra, hl = "ar") {
  const body = {
    context: {
      client: {
        clientName: "ANDROID_VR", clientVersion: VR_VERSION, deviceMake: "Pico", deviceModel: "A8110",
        osName: "Android", osVersion: "10", androidSdkVersion: 29, hl, gl: GL,
      },
    },
    ...extra,
  };
  const r = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": VR_UA,
      "X-YouTube-Client-Name": "28",
      "X-YouTube-Client-Version": VR_VERSION,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${endpoint} ${r.status}`);
  return r.json();
}

function collect(root, keys, map) {
  const out = [];
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    for (const k of keys) {
      if (node[k]) {
        const v = map(node[k]);
        if (v && !seen.has(v.id)) {
          seen.add(v.id);
          out.push(v);
        }
        return;
      }
    }
    for (const k in node) walk(node[k]);
  };
  walk(root);
  return out;
}

function track(v) {
  if (!v.videoId) return null;
  const len = text(v.lengthText);
  if (!len) return null; // live streams and shorts without a length
  return {
    id: v.videoId,
    title: text(v.title),
    author: text(v.longBylineText || v.shortBylineText || v.ownerText).trim(),
    duration: parseLength(len),
  };
}

/** Search videos. Returns [{ id, title, author, duration }]. */
export async function search(query, hl = "ar") {
  const j = await vr("search", { query }, hl);
  const out = collect(j.contents, ["compactVideoRenderer", "videoRenderer"], track);
  if (out.length) return out;
  // Seen from Syria: a query that finds nothing (or an error page) and plenty a moment later.
  await new Promise((ok) => setTimeout(ok, 700));
  const again = collect((await vr("search", { query }, hl)).contents, ["compactVideoRenderer", "videoRenderer"], track);
  if (again.length) return again;
  // ANDROID_VR now and then finds nothing where the website finds plenty
  // ("fairuz kifak inta"): ask as the website then (bigger reply, only in that case).
  const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20251120.01.00", hl, gl: GL } }, query }),
  });
  if (!r.ok) return out;
  return collect((await r.json()).contents, ["videoRenderer"], track);
}

/** Search playlists: [{ id, title, author, count, cover }] (cover = a video id). */
export async function searchPlaylists(query, hl = "ar") {
  const j = await vr("search", { query, params: "EgIQAw==" }, hl);
  return collect(j.contents, ["compactPlaylistRenderer", "playlistRenderer"], (p) => {
    const cover = (p.thumbnail?.thumbnails?.[0]?.url || "").match(/\/vi\/([\w-]{11})\//)?.[1];
    if (!p.playlistId || !cover) return null;
    return {
      id: p.playlistId,
      title: text(p.title),
      author: text(p.shortBylineText || p.longBylineText).trim(),
      count: Number(text(p.videoCountShortText || p.videoCountText).replace(/\D/g, "")) || 0,
      cover,
    };
  });
}

/** A playlist's songs (first page, up to ~100). */
export async function playlist(id, hl = "ar") {
  const j = await vr("browse", { browseId: id.startsWith("VL") ? id : `VL${id}` }, hl);
  const h = collect(j.header || j, ["playlistHeaderRenderer"], (x) => ({ id: "h", title: text(x.title), author: text(x.ownerText) }))[0];
  return {
    id,
    title: h?.title || "",
    author: h?.author || "",
    tracks: collect(j.contents, ["playlistVideoRenderer", "compactVideoRenderer"], track),
  };
}

/** YouTube's radio (mix) for a song: what plays next, like "Up next". */
export async function radio(videoId, hl = "ar") {
  const j = await vr("next", { videoId, playlistId: `RD${videoId}` }, hl);
  const panel = collect(j.contents, ["playlistPanelVideoRenderer"], track);
  return panel.length > 3 ? panel : collect(j.contents, ["compactVideoRenderer"], track);
}

const CLIENTS = {
  VISIONOS: {
    name: "VISIONOS", id: "101", version: "1.02", ua: UA,
    model: "RealityDevice17,1", os: "visionOS", osVersion: "26.5.23O471",
  },
  // Plays "Made for Kids" videos that VISIONOS refuses (direct AAC/H.264 files).
  IOS_PRODUCER: {
    name: "IOS_PRODUCER", id: "92", version: "0.147.945",
    ua: "com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    model: "iPhone16,2", os: "iPhone", osVersion: "18.3.2.22D82",
  },
};

async function playerWith(id, c) {
  const vd = await getVisitor();
  const body = {
    context: {
      client: {
        clientName: c.name, clientVersion: c.version, deviceMake: "Apple",
        deviceModel: c.model, userAgent: c.ua, osName: c.os, osVersion: c.osVersion,
        hl: "en", gl: GL, visitorData: vd,
      },
    },
    videoId: id,
    contentCheckOk: true,
    racyCheckOk: true,
  };
  const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": c.ua,
      "X-YouTube-Client-Name": c.id,
      "X-YouTube-Client-Version": c.version,
      "X-Goog-Visitor-Id": vd,
      Origin: "https://www.youtube.com",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`player ${r.status}`);
  return r.json();
}

/**
 * Stream info for a video: direct URLs for all audio and video formats.
 * URLs are bound to the IP that asked and expire after ~6 h.
 */
export async function info(id) {
  for (let attempt = 0; ; attempt++) {
    const inf = await infoOnce(id);
    const used = visitor;
    if (!used || used.good || attempt >= 5) return inf;
    const works = await sessionWorks(inf);
    if (works) used.good = true;
    if (works !== false) return inf;
    if (visitor === used) renewSession();
  }
}

async function infoOnce(id) {
  let j = await playerWith(id, CLIENTS.VISIONOS);
  if (j?.playabilityStatus?.status !== "OK") {
    const alt = await playerWith(id, CLIENTS.IOS_PRODUCER).catch(() => null);
    if (alt?.playabilityStatus?.status === "OK") j = alt;
  }
  const st = j?.playabilityStatus;
  if (st?.status !== "OK") throw new Error(st?.reason || st?.status || "غير متاح");
  const sd = j.streamingData || {};
  const d = j.videoDetails || {};
  const audio = [];
  const video = [];
  for (const f of sd.adaptiveFormats || []) {
    if (!f.url) continue;
    const [mime] = f.mimeType.split(";");
    const codec = (f.mimeType.match(/codecs="([^"]+)"/) || [])[1] || "";
    const base = {
      itag: f.itag, mime, codec, url: f.url,
      size: Number(f.contentLength || 0), bitrate: f.bitrate || 0,
      // Dubbed tracks repeat an itag; keep the original language.
      original: !f.audioTrack || f.audioTrack.audioIsDefault || /acont.{0,4}original/.test(atobSafe(f.xtags)),
    };
    if (mime.startsWith("audio/")) audio.push(base);
    else video.push({ ...base, height: f.height || 0, fps: f.fps || 0 });
  }
  return {
    id,
    title: d.title || "",
    author: d.author || "",
    duration: Number(d.lengthSeconds || 0),
    live: !!d.isLiveContent && !sd.adaptiveFormats,
    hls: sd.hlsManifestUrl || null,
    audio,
    video,
    expires: Date.now() + (Number(sd.expiresInSeconds || 21000) - 300) * 1000,
  };
}

function atobSafe(s) {
  if (!s) return "";
  try {
    const b = s.replace(/-/g, "+").replace(/_/g, "/");
    return typeof atob === "function" ? atob(b) : Buffer.from(b, "base64").toString("latin1");
  } catch {
    return "";
  }
}

/**
 * Audio to play or save. AAC in MP4 plays everywhere (iPhone Safari included).
 * low: itag 139 (~48 kbps, ~0.35 MB/min). high: itag 140 (~130 kbps).
 */
export function pickAudio(inf, quality = "low", { opus = false } = {}) {
  const pool = inf.audio.filter((a) => a.original);
  const list = pool.length ? pool : inf.audio;
  const by = (itags) => itags.map((i) => list.find((a) => a.itag === i)).find(Boolean);
  if (opus) return by([251, 250, 249]) || by([140, 139]);
  return (quality === "high" ? by([140, 139]) : by([139, 140])) || list.find((a) => a.mime === "audio/mp4") || list[0];
}

/**
 * Download choices for video, one per height, with the audio it is merged with.
 * Up to 1080p: H.264 + AAC -> .mp4 (plays on every phone).
 * Above 1080p YouTube has only VP9/AV1: VP9 + Opus -> .webm.
 */
export function videoChoices(inf) {
  const heights = [...new Set(inf.video.map((v) => v.height))].sort((a, b) => b - a);
  const out = [];
  for (const h of heights) {
    const at = inf.video.filter((v) => v.height === h);
    const avc = at.find((v) => v.codec.startsWith("avc1"));
    const vp9 = at.find((v) => v.codec.startsWith("vp9") || v.codec.startsWith("vp09"));
    const v = avc || vp9;
    if (!v) continue;
    const container = avc ? "mp4" : "webm";
    const a = container === "mp4" ? pickAudio(inf, "high") : pickAudio(inf, "high", { opus: true });
    if (!a) continue;
    const aOk = container === "webm" ? a.mime === "audio/webm" : a.mime === "audio/mp4";
    if (!aOk) continue;
    out.push({ height: h, fps: v.fps, container, video: v, audio: a, size: v.size + a.size });
  }
  return out;
}

/**
 * A master playlist holding one H.264 rendition of `height` (or the nearest below)
 * and its audio, so the player can't climb to a costlier quality on its own.
 * `rewrite` maps each URL (for the server's proxy).
 */
export function singleVariantMaster(masterText, height, rewrite = (u) => u) {
  const lines = masterText.split(/\r?\n/);
  const media = new Map(); // group-id -> line
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("#EXT-X-MEDIA:") && /TYPE=AUDIO/.test(l)) {
      const g = (l.match(/GROUP-ID="([^"]+)"/) || [])[1];
      if (g && !media.has(g)) media.set(g, l);
    } else if (l.startsWith("#EXT-X-STREAM-INF:")) {
      const res = (l.match(/RESOLUTION=\d+x(\d+)/) || [])[1];
      const codecs = (l.match(/CODECS="([^"]+)"/) || [])[1] || "";
      variants.push({ inf: l, url: lines[i + 1], h: Number(res || 0), avc: codecs.startsWith("avc1"), audio: (l.match(/AUDIO="([^"]+)"/) || [])[1] });
    }
  }
  const avc = variants.filter((v) => v.avc);
  const pool = avc.length ? avc : variants;
  const below = pool.filter((v) => v.h <= height).sort((a, b) => b.h - a.h);
  const v = below[0] || pool.sort((a, b) => a.h - b.h)[0];
  if (!v) throw new Error("no HLS variant");
  const out = ["#EXTM3U", "#EXT-X-INDEPENDENT-SEGMENTS"];
  if (v.audio && media.has(v.audio)) {
    out.push(media.get(v.audio).replace(/URI="([^"]+)"/, (_, u) => `URI="${rewrite(u)}"`));
  }
  out.push(v.inf.replace(/,?SUBTITLES="[^"]*"/, ""), rewrite(v.url));
  return { text: out.join("\n") + "\n", height: v.h };
}

/** Byte ranges no larger than 1 MiB: some networks cut longer reads of these URLs off. */
export const CHUNK = 1024 * 1024;
export function rangeUrl(url, start, end) {
  return `${url}&range=${start}-${end}`;
}
