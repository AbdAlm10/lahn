import { useEffect, useRef, type ReactNode } from "react";
import { settings } from "../store";
import { glowBox, onPulse, shine } from "./light.web";

// Fine noise over the light: without it, wide dark gradients show bands.
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>',
)}")`;
const fill = { position: "absolute", inset: 0 } as const;

/** The room's light, behind the whole app. */
export function Ambient({ strong }: { strong?: boolean }) {
  const mode = settings.use().light;
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mode === "off") return;
    const a = shine(cv.current!, { ratio: 16 / 9, blur: 4, spill: 0, light: 1.35 });
    const b = onPulse((at) => {
      const v = at(280);
      if (box.current) box.current.style.transform = `scale(${1 + v * 0.05})`;
    });
    return () => (a(), b());
  }, [mode]);
  return (
    <div aria-hidden style={{ ...fill, overflow: "hidden", pointerEvents: "none", background: "#08080a" }}>
      {mode !== "off" ? (
        <>
          <div ref={box} style={{ ...fill, inset: "-12%", willChange: "transform" }}>
            <canvas ref={cv} style={{ width: "100%", height: "100%", opacity: strong ? 0.95 : 0.7, transition: "opacity .7s ease-out" }} />
          </div>
          {/* Light falls from above and dies toward the floor, where the text and controls are. */}
          <div style={{ ...fill, background: "radial-gradient(130% 110% at 50% -10%, rgba(8,8,10,.06) 0%, rgba(8,8,10,.46) 52%, rgba(8,8,10,.84) 100%)" }} />
          <div style={{ ...fill, backgroundImage: GRAIN, opacity: 0.055 }} />
        </>
      ) : null}
    </div>
  );
}

// blur, size, strength, and how late each ring hears the music (ms)
const RINGS = [
  [2.2, 1.0, 0.85, 0],
  [4.4, 1.07, 0.6, 130],
  [8, 1.18, 0.45, 280],
] as const;
const SPILL = 26;

/** صدى's signature: the picture throws its light around it in three rings, and each ring
 *  answers the beat a little later than the one before it, like an echo. */
export function Echo({ children, ratio = 1 }: { children: ReactNode; ratio?: number }) {
  const mode = settings.use().light;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode === "off") return;
    const rings = [...box.current!.children] as HTMLElement[];
    const off = rings.map((r, i) => shine(r.firstElementChild as HTMLCanvasElement, { ratio, blur: RINGS[i][0], spill: SPILL, light: 1.4 }));
    off.push(onPulse((at) => {
      rings.forEach((r, i) => {
        const [, size, power, late] = RINGS[i];
        const v = at(late);
        r.style.transform = `scale(${size + v * 0.035 * (i + 1)})`;
        r.style.opacity = String(power * (0.72 + v * 0.5));
      });
    }));
    return () => off.forEach((f) => f());
  }, [mode, ratio]);
  return (
    <div style={{ position: "relative" }}>
      {mode !== "off" ? (
        <div ref={box} aria-hidden style={{ ...fill, pointerEvents: "none" }}>
          {RINGS.map(([, size, power], i) => (
            <div key={i} style={{ ...fill, transform: `scale(${size})`, opacity: power * 0.8, willChange: "transform, opacity" }}>
              <canvas style={glowBox({ ratio, spill: SPILL })} />
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}
