// Server for the web version (and iPhone): the browser can't call YouTube itself
// (CORS), and YouTube's URLs are bound to the IP that asked, so this server asks and
// passes the bytes through. Also merges video + audio for downloads with ffmpeg.
//
//   PORT=8080 KEY=optional-secret node index.js
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";
import * as yt from "../app/src/yt/yt.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const KEY = process.env.KEY || "";
const WEB_DIR = process.env.WEB_DIR || path.join(here, "..", "app", "dist");
const TMP = path.join(os.tmpdir(), "lahn-jobs");
fs.mkdirSync(TMP, { recursive: true });

// ---- info cache (URLs live ~6 h) ----
const infos = new Map();
async function getInfo(id) {
  if (!/^[\w-]{11}$/.test(id)) throw httpError(400, "bad id");
  const c = infos.get(id);
  if (c && c.expires > Date.now()) return c;
  const i = await yt.info(id);
  infos.set(id, i);
  if (infos.size > 500) infos.delete(infos.keys().next().value);
  return i;
}

function httpError(status, msg) {
  return Object.assign(new Error(msg), { status });
}

function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body) || typeof body === "string";
  let data = isBuf ? body : JSON.stringify(body);
  const h = { "Content-Type": isBuf ? "text/plain; charset=utf-8" : "application/json; charset=utf-8", ...headers };
  // JSON and playlists are small but very compressible: gzip them for the phone.
  const textual = !Buffer.isBuffer(body) && data.length > 1024;
  if (textual && /\bgzip\b/.test(res.req.headers["accept-encoding"] || "")) {
    data = zlib.gzipSync(data);
    h["Content-Encoding"] = "gzip";
    h.Vary = "Accept-Encoding";
  }
  res.writeHead(status, h);
  res.end(data);
}

// Public info: no googlevideo URLs leave the server.
function publicInfo(i) {
  return {
    id: i.id, title: i.title, author: i.author, duration: i.duration,
    audio: { low: yt.pickAudio(i, "low")?.size || 0, high: yt.pickAudio(i, "high")?.size || 0 },
    video: yt.videoChoices(i).map((c) => ({ height: c.height, fps: c.fps, container: c.container, size: c.size })),
  };
}

// ---- byte proxy with Range, at most 1 MiB per upstream read ----
async function proxyRange(req, res, fmt) {
  const total = fmt.size;
  let start = 0;
  let end = total - 1;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (m) {
    if (m[1]) start = Number(m[1]);
    if (m[2]) end = Math.min(Number(m[2]), total - 1);
  }
  end = Math.min(end, start + yt.CHUNK - 1);
  if (start >= total) return send(res, 416, "", { "Content-Range": `bytes */${total}` });
  const up = await fetch(yt.rangeUrl(fmt.url, start, end), { headers: yt.MEDIA_HEADERS });
  if (!up.ok) throw httpError(502, `upstream ${up.status}`);
  const buf = Buffer.from(await up.arrayBuffer());
  res.writeHead(206, {
    "Content-Type": fmt.mime,
    "Content-Length": buf.length,
    "Content-Range": `bytes ${start}-${start + buf.length - 1}/${total}`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  });
  res.end(buf);
}

// ---- HLS through the proxy (video playback on the web) ----
const sign = (u) => crypto.createHmac("sha256", SECRET).update(u).digest("base64url").slice(0, 16);
const SECRET = KEY || crypto.randomBytes(16).toString("hex");
function proxied(u) {
  return `/api/p?u=${encodeURIComponent(u)}&s=${sign(u)}`;
}
function rewritePlaylist(text, base) {
  return text
    .split(/\r?\n/)
    .map((l) => {
      if (!l) return l;
      if (l.startsWith("#")) return l.replace(/URI="([^"]+)"/g, (_, u) => `URI="${proxied(new URL(u, base).href)}"`);
      return proxied(new URL(l, base).href);
    })
    .join("\n");
}

// ---- download jobs ----
const jobs = new Map();

async function fetchToFile(fmt, file, onBytes) {
  const fh = await fsp.open(file, "w");
  try {
    const parts = [];
    for (let s = 0; s < fmt.size; s += yt.CHUNK) parts.push([s, Math.min(s + yt.CHUNK, fmt.size) - 1]);
    let next = 0;
    const worker = async () => {
      while (next < parts.length) {
        const [s, e] = parts[next++];
        let buf;
        for (let attempt = 0; ; attempt++) {
          try {
            const r = await fetch(yt.rangeUrl(fmt.url, s, e), { headers: yt.MEDIA_HEADERS });
            if (!r.ok) throw new Error(`upstream ${r.status}`);
            buf = Buffer.from(await r.arrayBuffer());
            if (buf.length !== e - s + 1) throw new Error("short read");
            break;
          } catch (err) {
            if (attempt >= 3) throw err;
            await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)));
          }
        }
        await fh.write(buf, 0, buf.length, s);
        onBytes(buf.length);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    await fh.close();
  }
}

function ffmpeg(args) {
  return new Promise((ok, fail) => {
    const p = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...args]);
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(err.slice(-400) || `ffmpeg ${code}`))));
  });
}

function safeName(s) {
  return (s || "audio").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

async function runJob(job) {
  const i = await getInfo(job.videoId);
  const base = path.join(TMP, job.id);
  let parts;
  let ext;
  if (job.kind === "audio") {
    const a = yt.pickAudio(i, job.quality === "low" ? "low" : "high");
    parts = [a];
    ext = "m4a";
  } else {
    const c = yt.videoChoices(i).find((x) => x.height === Number(job.height)) || yt.videoChoices(i).at(-1);
    parts = [c.video, c.audio];
    ext = c.container;
  }
  job.total = parts.reduce((s, p) => s + p.size, 0);
  const files = parts.map((_, k) => `${base}.${k}`);
  for (let k = 0; k < parts.length; k++) {
    await fetchToFile(parts[k], files[k], (n) => (job.done += n));
  }
  job.status = "merging";
  const out = `${base}.${ext}`;
  const meta = ["-metadata", `title=${i.title}`, "-metadata", `artist=${i.author}`];
  if (parts.length === 1) {
    await ffmpeg(["-i", files[0], "-c", "copy", ...meta, "-movflags", "+faststart", out]);
  } else {
    await ffmpeg(["-i", files[0], "-i", files[1], "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", ...meta,
      ...(ext === "mp4" ? ["-movflags", "+faststart"] : []), out]);
  }
  for (const f of files) fsp.rm(f, { force: true });
  job.file = out;
  job.name = `${safeName(i.title)}${job.kind === "video" ? ` ${job.height}p` : ""}.${ext}`;
  job.status = "ready";
}

// Delete finished files after an hour.
setInterval(() => {
  for (const [id, j] of jobs) {
    if (Date.now() - j.at > 3600e3) {
      if (j.file) fsp.rm(j.file, { force: true });
      jobs.delete(id);
    }
  }
}, 600e3).unref();

// ---- static web app ----
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json", ".ttf": "font/ttf",
};
async function serveStatic(req, res, pathname) {
  let file = path.join(WEB_DIR, decodeURIComponent(pathname));
  if (!file.startsWith(WEB_DIR)) return send(res, 403, "forbidden");
  let st = await fsp.stat(file).catch(() => null);
  if (!st || st.isDirectory()) {
    file = path.join(WEB_DIR, "index.html");
    st = await fsp.stat(file).catch(() => null);
    if (!st) return send(res, 404, "web build missing: run `npm run build:web` in app/");
  }
  const ext = path.extname(file);
  const headers = {
    "Content-Type": TYPES[ext] || "application/octet-stream",
    "Cache-Control": file.includes(`${path.sep}_expo${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
  };
  // Text files go out compressed (the app's JS shrinks to about a quarter).
  if (/\.(js|html|css|json|webmanifest|svg)$/.test(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    const k = `${file}:${st.mtimeMs}`;
    let gz = gzCache.get(k);
    if (!gz) {
      gz = zlib.gzipSync(await fsp.readFile(file), { level: 9 });
      gzCache.set(k, gz);
    }
    res.writeHead(200, { ...headers, "Content-Encoding": "gzip", "Content-Length": gz.length, Vary: "Accept-Encoding" });
    return res.end(gz);
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  fs.createReadStream(file).pipe(res);
}
const gzCache = new Map();

// ---- routes ----
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const q = url.searchParams;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range, X-Key");
  res.setHeader("Access-Control-Expose-Headers", "Content-Range, Content-Length");
  if (req.method === "OPTIONS") return send(res, 204, "");
  try {
    if (!p.startsWith("/api/")) return await serveStatic(req, res, p);
    if (p === "/api/ping") return send(res, 200, { ok: true });
    // Media URLs are opened by <audio>/<video>, which can't send headers: the key and
    // the per-URL signature ride in the query string there.
    if (KEY && p !== "/api/p" && (req.headers["x-key"] || q.get("key")) !== KEY) throw httpError(401, "key");

    if (p === "/api/search") {
      const query = (q.get("q") || "").trim();
      if (!query) return send(res, 200, []);
      return send(res, 200, await yt.search(query, q.get("hl") || "ar"), { "Cache-Control": "private, max-age=600" });
    }
    if (p === "/api/radio") {
      const id = q.get("id") || "";
      if (!/^[\w-]{11}$/.test(id)) throw httpError(400, "bad id");
      return send(res, 200, await yt.radio(id, q.get("hl") || "ar"), { "Cache-Control": "private, max-age=1800" });
    }
    if (p === "/api/playlists") {
      return send(res, 200, await yt.searchPlaylists((q.get("q") || "").trim() || "music", q.get("hl") || "ar"), { "Cache-Control": "private, max-age=3600" });
    }
    if (p === "/api/playlist") {
      const id = q.get("id") || "";
      if (!/^[\w-]{10,64}$/.test(id)) throw httpError(400, "bad id");
      return send(res, 200, await yt.playlist(id, q.get("hl") || "ar"), { "Cache-Control": "private, max-age=1800" });
    }
    if (p === "/api/info") return send(res, 200, publicInfo(await getInfo(q.get("id") || "")));
    if (p === "/api/audio") {
      const i = await getInfo(q.get("id") || "");
      const a = yt.pickAudio(i, q.get("q") === "high" ? "high" : "low");
      if (!a) throw httpError(404, "no audio");
      return await proxyRange(req, res, a);
    }
    if (p === "/api/hls") {
      const i = await getInfo(q.get("id") || "");
      if (!i.hls) throw httpError(404, "no hls");
      const master = await (await fetch(i.hls, { headers: yt.MEDIA_HEADERS })).text();
      const { text } = yt.singleVariantMaster(master, Number(q.get("h") || 360), proxied);
      return send(res, 200, text, { "Content-Type": "application/vnd.apple.mpegurl" });
    }
    if (p === "/api/p") {
      const u = q.get("u") || "";
      const host = new URL(u).hostname;
      if (!/(^|\.)googlevideo\.com$/.test(host) || q.get("s") !== sign(u)) throw httpError(403, "forbidden");
      const up = await fetch(u, { headers: yt.MEDIA_HEADERS });
      if (!up.ok) throw httpError(502, `upstream ${up.status}`);
      const type = up.headers.get("content-type") || "";
      if (/mpegurl/i.test(type) || u.includes("/hls_playlist/")) {
        return send(res, 200, rewritePlaylist(await up.text(), u), { "Content-Type": "application/vnd.apple.mpegurl" });
      }
      const buf = Buffer.from(await up.arrayBuffer());
      return send(res, 200, buf, { "Content-Type": type || "video/mp2t", "Cache-Control": "private, max-age=3600" });
    }
    if (p === "/api/jobs" && req.method === "POST") {
      let body = "";
      for await (const c of req) body += c;
      const b = JSON.parse(body || "{}");
      const job = {
        id: crypto.randomUUID(), videoId: String(b.id || ""), kind: b.kind === "video" ? "video" : "audio",
        quality: b.quality, height: b.height, status: "downloading", done: 0, total: 0, at: Date.now(),
      };
      jobs.set(job.id, job);
      runJob(job).catch((e) => {
        job.status = "error";
        job.error = e.message;
      });
      return send(res, 200, { id: job.id });
    }
    const jm = /^\/api\/jobs\/([\w-]+)(\/file)?$/.exec(p);
    if (jm) {
      const job = jobs.get(jm[1]);
      if (!job) throw httpError(404, "no job");
      if (!jm[2]) return send(res, 200, { status: job.status, done: job.done, total: job.total, error: job.error, name: job.name });
      if (job.status !== "ready") throw httpError(409, "not ready");
      const st = await fsp.stat(job.file);
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": st.size,
        "Content-Disposition": `attachment; filename="download.${path.extname(job.file).slice(1)}"; filename*=UTF-8''${encodeURIComponent(job.name)}`,
      });
      return fs.createReadStream(job.file).pipe(res);
    }
    throw httpError(404, "not found");
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 500, { error: e.message });
    else res.destroy();
  }
});

server.listen(PORT, () => console.log(`Lahn server on http://localhost:${PORT}${KEY ? " (key required)" : ""}`));
