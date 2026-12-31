import { useSyncExternalStore } from "react";
import { thumb } from "../yt/yt.js";

// The light of the room, like YouTube's ambient mode: a tiny picture (48x27) of the cover,
// or of the video's current frame, that every glowing surface shows enlarged and blurred.
// It also names the accent colour, and moves with the sound.
const W = 48;
const H = 27;
const src = document.createElement("canvas");
src.width = W;
src.height = H;
const ctx = src.getContext("2d", { willReadFrequently: true })!;
ctx.fillStyle = "#08080a";
ctx.fillRect(0, 0, W, H);

let id = "";
let cover: HTMLImageElement | null = null;
let until = 0; // the cover is still fading in
let video: HTMLVideoElement | null = null;
let live = true;
let raf = 0;
let last = 0;
let lastFrame = 0;
let lastTint = 0;

const subs = new Set<() => void>();
const sinks = new Set<() => void>();
const pulses = new Set<(at: (ago: number) => number) => void>();
const still = matchMedia("(prefers-reduced-motion: reduce)");

export function useArt() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => id, () => id);
}

export function setArt(next: string) {
  if (next === id || !next) return;
  id = next;
  subs.forEach((f) => f());
  const im = new Image();
  im.crossOrigin = "anonymous";
  im.onload = () => {
    if (next !== id) return;
    cover = im;
    until = performance.now() + 1600;
    tint(im);
    wake();
  };
  im.src = thumb(next, "medium");
}

/** While a video plays, its frames are the light. */
export function setVideo(v: HTMLVideoElement | null) {
  video = v;
  if (!v) until = performance.now() + 1600; // back to the cover
  wake();
}
export function setLive(on: boolean) {
  live = on;
  if (!on) level = 0;
}

/** The glow is blurred here, 54 pixels high, and only stretched by the page: blurring it at
 *  full size with CSS on every video frame is what makes ambient light heavy. */
const TALL = 54;
export type Glow = {
  ratio: number;
  /** In canvas pixels. */
  blur: number;
  /** Empty room around the picture for its light to spill into; 0 fills the canvas edge to edge. */
  spill: number;
  /** Well above 1, bright oranges clip and turn olive. */
  light: number;
};
/** Where the page puts the canvas so that the picture inside it covers the box exactly. */
export const glowBox = ({ ratio, spill }: Pick<Glow, "ratio" | "spill">) => ({
  position: "absolute" as const,
  left: `${(-spill / (TALL * ratio)) * 100}%`, width: `${(1 + (2 * spill) / (TALL * ratio)) * 100}%`,
  top: `${(-spill / TALL) * 100}%`, height: `${(1 + (2 * spill) / TALL) * 100}%`,
});
export function shine(el: HTMLCanvasElement, { ratio, blur, spill, light }: Glow) {
  const w = Math.round(TALL * ratio);
  el.width = w + spill * 2;
  el.height = TALL + spill * 2;
  const c = el.getContext("2d")!;
  // Older Safari can't blur in a canvas; there the page does it.
  if (!("filter" in c)) el.style.filter = `blur(${blur * 9}px) saturate(1.4) brightness(${light})`;
  const cut = H * ratio; // the middle of the frame, as wide as this box
  const over = spill ? 0 : blur * 2.5; // edge to edge: push the blurred border outside
  const paint = () => {
    c.clearRect(0, 0, el.width, el.height);
    c.filter = `blur(${blur}px) saturate(1.4) brightness(${light})`;
    c.drawImage(src, (W - cut) / 2, 0, cut, H, spill - over, spill - over, w + over * 2, TALL + over * 2);
  };
  paint();
  sinks.add(paint);
  return () => void sinks.delete(paint);
}
/** Called while sound plays; `at(ms)` is how loud it was that long ago: later rings echo it. */
export function onPulse(f: (at: (ago: number) => number) => void) {
  pulses.add(f);
  return () => void pulses.delete(f);
}

// ---- sound -> level (0..1), mostly from the bass ----
let level = 0;
let target = 0;
let peak = 0.05;
let heard = 0;
let lp = 0;
export function sound(frames: number[], volume: number) {
  if (!live || still.matches || volume < 0.02) return;
  let sum = 0;
  for (const x of frames) {
    lp += 0.03 * (x - lp); // about 200 Hz and below
    sum += lp * lp;
  }
  const rms = Math.sqrt(sum / frames.length) / volume;
  peak = Math.max(rms, peak * 0.9985, 0.01);
  target = Math.min(1, (rms / peak) ** 1.6);
  heard = performance.now();
  wake();
}
const past = new Float32Array(64); // one value per 16 ms
let head = 0;

function wake() {
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

function frame(now: number) {
  raf = 0;
  const dt = Math.min(100, now - last);
  last = now;
  let dirty = false;
  if (video) {
    if (now - lastFrame > 66 && video.readyState >= 2 && !video.paused) {
      lastFrame = now;
      // Each frame is only mixed in, so cuts melt instead of flashing.
      ctx.globalAlpha = still.matches ? 0.06 : 0.22;
      ctx.drawImage(video, 0, 0, W, H);
      dirty = true;
      if (now - lastTint > 1500) tint(src);
    }
  } else if (cover && now < until) {
    ctx.globalAlpha = 1 - Math.exp(-dt / 260);
    ctx.drawImage(cover, 0, 0, W, H);
    dirty = true;
  }
  if (dirty) for (const paint of sinks) paint();

  const playing = now - heard < 300;
  if (playing || level > 0.004) {
    const to = playing ? target : 0;
    level += (to - level) * (1 - Math.exp(-dt / (to > level ? 45 : 240)));
    for (let k = Math.max(1, Math.round(dt / 16)); k--; ) past[(head = (head + 1) % 64)] = level;
    for (const f of pulses) f((ago) => past[(head - Math.min(63, Math.round(ago / 16)) + 64) % 64]);
  }
  if (video || (cover && now < until) || playing || level > 0.004) raf = requestAnimationFrame(frame);
}

// ---- accent: the cover's strongest hue, at a lightness that reads on black ----
const probe = document.createElement("canvas");
probe.width = W;
probe.height = H;
const pctx = probe.getContext("2d", { willReadFrequently: true })!;
function tint(from: CanvasImageSource) {
  lastTint = performance.now();
  pctx.drawImage(from, 0, 0, W, H);
  let d: Uint8ClampedArray;
  try {
    d = pctx.getImageData(0, 0, W, H).data;
  } catch {
    return;
  }
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const bins = Array.from({ length: 24 }, () => [0, 0, 0]); // weight, a, b
  let total = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = lin(d[i]), g = lin(d[i + 1]), b = lin(d[i + 2]);
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b);
    const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
    const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    const L = 0.2105 * l + 0.7936 * m - 0.0041 * s;
    const A = 1.978 * l - 2.4286 * m + 0.4506 * s;
    const B = 0.0259 * l + 0.7828 * m - 0.8087 * s;
    const c = Math.hypot(A, B);
    if (L < 0.2 || c < 0.035) continue;
    const bin = bins[Math.floor(((Math.atan2(B, A) / Math.PI + 1) / 2) * 23.999)];
    const w = c * c * L;
    bin[0] += w;
    bin[1] += A * w;
    bin[2] += B * w;
    total += w;
  }
  const best = bins.reduce((x, y) => (y[0] > x[0] ? y : x));
  const [w, a, b] = best;
  // A grey cover gives a plain warm white.
  const color = total < 0.35 ? "oklch(0.9 0.025 80)" : `oklch(0.82 ${Math.min(0.13, Math.max(0.07, Math.hypot(a, b) / w)).toFixed(3)} ${((Math.atan2(b, a) * 180) / Math.PI).toFixed(1)})`;
  document.documentElement.style.setProperty("--accent", color);
}
