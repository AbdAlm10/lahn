// صدى's engine. A web page can't call YouTube (no CORS, and stream URLs are bound to the
// IP that asked), so this runs on the same device as the page and does it for it.
// Request in, Response out: the Windows app plugs it into its own `sada://` scheme (no
// port, no server), and web.js serves the same thing to the browser on localhost.
import fsp from "node:fs/promises";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { spawn } from "node:child_process";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".ttf": "font/ttf", ".woff2": "font/woff2",
  ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm",
};
const HLS = "application/vnd.apple.mpegurl";

// Pictures from YouTube, lyrics from LRCLIB, and the optional Google/Supabase sign-in.
const CSP = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client", "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://i.ytimg.com https://*.googleusercontent.com", "media-src 'self' blob:", "worker-src 'self' blob:",
  "connect-src 'self' https://lrclib.net https://*.supabase.co https://accounts.google.com", "frame-src https://accounts.google.com", "object-src 'none'", "base-uri 'none'",
].join("; ");

const httpError = (status, msg) => Object.assign(new Error(msg), { status });
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
const maxAge = (s) => ({ "Cache-Control": `private, max-age=${s}` });

/** "bytes=a-b" against a known size; null when it can't be satisfied. */
function parseRange(header, total) {
  const m = /bytes=(\d*)-(\d*)/.exec(header || "");
  if (!m || (!m[1] && !m[2])) return { start: 0, end: total - 1 };
  const start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  return start < total && start <= end ? { start, end } : null;
}

function safeName(s) {
  return (s || "audio").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "") || "audio";
}

/**
 * @param {object} o
 * @param {object} o.yt          app/src/yt/yt.js
 * @param {string} o.webDir      the exported web app
 * @param {string} o.ffmpeg      path of the ffmpeg binary
 * @param {string} [o.saveDir]   where downloads land on this device; without it they are sent to the browser
 * @param {(file: string) => void} [o.reveal]  show a saved file in its folder
 * @param {string} [o.key]       required on every call when set (only useful when shared on a network)
 */
export function createEngine({ yt, webDir, ffmpeg: ffmpegPath, saveDir = "", reveal, key = "" }) {
  const TMP = path.join(os.tmpdir(), "sada-jobs");
  fs.mkdirSync(TMP, { recursive: true });

  // ---- info cache (URLs live ~6 h) ----
  const infos = new Map();
  async function getInfo(id) {
    if (!/^[\w-]{11}$/.test(id || "")) throw httpError(400, "bad id");
    const c = infos.get(id);
    if (c && c.expires > Date.now()) return c;
    const i = await yt.info(id);
    infos.set(id, i);
    if (infos.size > 500) infos.delete(infos.keys().next().value);
    return i;
  }

  // googlevideo URLs stay here; the page only needs names and sizes.
  const publicInfo = (i) => ({
    id: i.id, title: i.title, author: i.author, duration: i.duration,
    audio: { low: yt.pickAudio(i, "low")?.size || 0, high: yt.pickAudio(i, "high")?.size || 0 },
    video: yt.videoChoices(i).map((c) => ({ height: c.height, fps: c.fps, container: c.container, size: c.size })),
  });

  // ---- audio bytes with Range ----
  // YouTube is read 1 MiB at a time, each piece only when the player wants more, but the
  // answer covers the whole range asked for: under sada:// Chromium takes a shorter one
  // for the end of the song.
  async function streamAudio(req, fmt) {
    const r = parseRange(req.headers.get("range"), fmt.size);
    if (!r) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${fmt.size}` } });
    const read = async (start) => {
      const end = Math.min(r.end, start + yt.CHUNK - 1);
      const up = await fetch(yt.rangeUrl(fmt.url, start, end), { headers: yt.MEDIA_HEADERS });
      if (!up.ok) throw httpError(502, `upstream ${up.status}`);
      const buf = new Uint8Array(await up.arrayBuffer());
      if (buf.length !== end - start + 1) throw httpError(502, "short read");
      return buf;
    };
    let piece = await read(r.start); // before answering, so that a refusal can be retried
    let at = r.start;
    const body = new ReadableStream({
      async pull(c) {
        piece ??= await read(at).catch(() => read(at));
        c.enqueue(piece);
        at += piece.length;
        piece = null;
        if (at > r.end) c.close();
      },
    }, { highWaterMark: 0 });
    return new Response(body, {
      status: 206,
      headers: {
        "Content-Type": fmt.mime, "Content-Length": String(r.end - r.start + 1), "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${r.start}-${r.end}/${fmt.size}`, ...maxAge(3600),
      },
    });
  }

  // ---- HLS (video playback): every URL inside a playlist comes back through here, signed ----
  const SECRET = crypto.randomBytes(16);
  const sign = (u) => crypto.createHmac("sha256", SECRET).update(u).digest("base64url").slice(0, 16);
  const proxied = (u) => `/api/p?u=${encodeURIComponent(u)}&s=${sign(u)}`;
  const rewritePlaylist = (text, base) =>
    text.split(/\r?\n/).map((l) => {
      if (!l) return l;
      if (l.startsWith("#")) return l.replace(/URI="([^"]+)"/g, (_, u) => `URI="${proxied(new URL(u, base).href)}"`);
      return proxied(new URL(l, base).href);
    }).join("\n");

  // ---- downloads ----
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
      const p = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...args], { windowsHide: true });
      let err = "";
      p.stderr.on("data", (d) => (err += d));
      p.on("error", fail);
      p.on("close", (code) => (code === 0 ? ok() : fail(new Error(err.slice(-400) || `ffmpeg ${code}`))));
    });
  }

  async function runJob(job) {
    const i = await getInfo(job.videoId);
    const base = path.join(TMP, job.id);
    let parts;
    let ext;
    if (job.kind === "audio") {
      parts = [yt.pickAudio(i, job.quality === "low" ? "low" : "high")];
      ext = "m4a";
    } else {
      const all = yt.videoChoices(i);
      const c = all.find((x) => x.height === Number(job.height)) || all.at(-1);
      parts = [c?.video, c?.audio];
      ext = c?.container;
    }
    if (parts.some((p) => !p)) throw new Error("لا توجد نسخة قابلة للتنزيل");
    job.total = parts.reduce((s, p) => s + p.size, 0);
    const files = parts.map((_, k) => `${base}.${k}`);
    const out = `${base}.${ext}`;
    try {
      for (let k = 0; k < parts.length; k++) await fetchToFile(parts[k], files[k], (n) => (job.done += n));
      job.status = "merging";
      const meta = ["-metadata", `title=${i.title}`, "-metadata", `artist=${i.author}`];
      await ffmpeg([
        ...files.flatMap((f) => ["-i", f]),
        ...(files.length > 1 ? ["-map", "0:v:0", "-map", "1:a:0"] : []),
        "-c", "copy", ...meta, ...(ext === "webm" ? [] : ["-movflags", "+faststart"]), out,
      ]);
    } finally {
      for (const f of files) fsp.rm(f, { force: true }).catch(() => {});
    }
    job.name = `${safeName(i.title)}${job.kind === "video" ? ` ${job.height}p` : ""}.${ext}`;
    if (saveDir) {
      await fsp.mkdir(saveDir, { recursive: true });
      const to = path.join(saveDir, job.name);
      await fsp.copyFile(out, to);
      await fsp.rm(out, { force: true });
      job.saved = job.name;
    } else job.file = out;
    job.status = "ready";
  }

  // Forget finished jobs (and their temporary files) after an hour.
  setInterval(() => {
    for (const [id, j] of jobs) {
      if (Date.now() - j.at < 3600e3 || j.status === "downloading" || j.status === "merging") continue;
      if (j.file) fsp.rm(j.file, { force: true }).catch(() => {});
      jobs.delete(id);
    }
  }, 600e3).unref();

  // ---- files on disk ----
  async function sendFile(req, file, headers = {}) {
    const { size } = await fsp.stat(file);
    const h = { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Accept-Ranges": "bytes", ...headers };
    const ranged = req.headers.get("range");
    const r = parseRange(ranged, size);
    if (!r) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    if (ranged) h["Content-Range"] = `bytes ${r.start}-${r.end}/${size}`;
    h["Content-Length"] = String(size ? r.end - r.start + 1 : 0);
    const body = size ? Readable.toWeb(fs.createReadStream(file, { start: r.start, end: r.end })) : null;
    return new Response(body, { status: ranged ? 206 : 200, headers: h });
  }

  async function serveStatic(req, pathname) {
    let file = path.join(webDir, decodeURIComponent(pathname));
    if (file !== webDir && !file.startsWith(webDir + path.sep)) throw httpError(403, "forbidden");
    const st = await fsp.stat(file).catch(() => null);
    if (!st || st.isDirectory()) {
      if (path.extname(file)) throw httpError(404, "not found");
      file = path.join(webDir, "index.html");
      if (!fs.existsSync(file)) return new Response("نسخة الويب غير مبنية: npm run build:web", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    const fixed = file.includes(`${path.sep}_expo${path.sep}`) || file.endsWith(".woff2");
    return sendFile(req, file, {
      "Cache-Control": fixed ? "public, max-age=31536000, immutable" : "no-cache",
      ...(file.endsWith(".html") ? { "Content-Security-Policy": CSP } : null),
    });
  }

  /** A saved download by name; never outside saveDir. */
  function savedFile(name) {
    if (!saveDir || !name || name !== path.basename(name)) throw httpError(404, "not found");
    const file = path.join(saveDir, name);
    if (!fs.existsSync(file)) throw httpError(404, "الملف لم يعد موجودًا");
    return file;
  }

  // ---- routes ----
  async function route(req) {
    const url = new URL(req.url);
    const p = url.pathname;
    const q = url.searchParams;
    if (!p.startsWith("/api/")) return serveStatic(req, p);
    // <audio>/<video> can't send headers, so the key rides in the query string.
    if (key && p !== "/api/p" && (req.headers.get("x-key") || q.get("key")) !== key) throw httpError(401, "key");
    const term = (q.get("q") || "").trim();
    const hl = q.get("hl") || "ar";

    switch (p) {
      case "/api/ping": return json({ ok: true, saves: !!saveDir });
      case "/api/search": return json(term ? await yt.search(term, hl) : [], 200, maxAge(600));
      case "/api/playlists": return json(await yt.searchPlaylists(term || "music", hl), 200, maxAge(3600));
      case "/api/radio": {
        const id = q.get("id") || "";
        if (!/^[\w-]{11}$/.test(id)) throw httpError(400, "bad id");
        return json(await yt.radio(id, hl), 200, maxAge(1800));
      }
      case "/api/playlist": {
        const id = q.get("id") || "";
        if (!/^[\w-]{10,64}$/.test(id)) throw httpError(400, "bad id");
        return json(await yt.playlist(id, hl), 200, maxAge(1800));
      }
      case "/api/info": return json(publicInfo(await getInfo(q.get("id"))));
      case "/api/audio": {
        const id = q.get("id");
        // YouTube now and then refuses a fresh URL (or the IP changed: a VPN went on), so ask
        // for a new one, a moment later.
        for (let attempt = 0; ; attempt++) {
          const a = yt.pickAudio(await getInfo(id), q.get("q") === "high" ? "high" : "low");
          if (!a) throw httpError(404, "لا يوجد صوت");
          try {
            return await streamAudio(req, a);
          } catch (e) {
            if (attempt >= 3) throw e;
            infos.delete(id);
            yt.renewSession();
            await new Promise((ok) => setTimeout(ok, 500 * (attempt + 1)));
          }
        }
      }
      case "/api/hls": {
        const i = await getInfo(q.get("id"));
        if (!i.hls) throw httpError(404, "لا يوجد فيديو");
        const master = await (await fetch(i.hls, { headers: yt.MEDIA_HEADERS })).text();
        const { text } = yt.singleVariantMaster(master, Number(q.get("h") || 360), proxied);
        return new Response(text, { headers: { "Content-Type": HLS } });
      }
      case "/api/p": {
        const u = q.get("u") || "";
        if (q.get("s") !== sign(u) || !/(^|\.)googlevideo\.com$/.test(new URL(u).hostname)) throw httpError(403, "forbidden");
        const up = await fetch(u, { headers: yt.MEDIA_HEADERS });
        if (!up.ok) throw httpError(502, `upstream ${up.status}`);
        const type = up.headers.get("content-type") || "";
        if (/mpegurl/i.test(type) || u.includes("/hls_playlist/")) {
          return new Response(rewritePlaylist(await up.text(), u), { headers: { "Content-Type": HLS } });
        }
        return new Response(await up.arrayBuffer(), { headers: { "Content-Type": type || "video/mp2t", ...maxAge(3600) } });
      }
      case "/api/files": // which downloads are still on this device
        return json(saveDir ? await fsp.readdir(saveDir).catch(() => []) : []);
      case "/api/file": return sendFile(req, savedFile(q.get("name")));
      case "/api/reveal": {
        if (req.method !== "POST") throw httpError(405, "POST");
        reveal?.(savedFile(q.get("name")));
        return json({ ok: true });
      }
      case "/api/jobs": {
        if (req.method !== "POST") throw httpError(405, "POST");
        const b = await req.json().catch(() => ({}));
        const job = {
          id: crypto.randomUUID(), videoId: String(b.id || ""), kind: b.kind === "video" ? "video" : "audio",
          quality: b.quality, height: Number(b.height) || 0, status: "downloading", done: 0, total: 0, at: Date.now(),
        };
        jobs.set(job.id, job);
        runJob(job).catch((e) => {
          job.status = "error";
          job.error = e.message;
        });
        return json({ id: job.id });
      }
    }
    const jm = /^\/api\/jobs\/([\w-]+)(\/file)?$/.exec(p);
    const job = jm && jobs.get(jm[1]);
    if (!job) throw httpError(404, "not found");
    if (!jm[2]) return json({ status: job.status, done: job.done, total: job.total, error: job.error, name: job.name, saved: job.saved });
    if (!job.file) throw httpError(409, "not ready");
    return sendFile(req, job.file, {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="download${path.extname(job.file)}"; filename*=UTF-8''${encodeURIComponent(job.name)}`,
    });
  }

  return async function handle(req) {
    try {
      return await route(req);
    } catch (e) {
      return json({ error: e.message }, e.status || 500);
    }
  };
}
