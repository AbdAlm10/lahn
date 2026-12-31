import { Platform } from "react-native";

const web = Platform.OS === "web";

export const C = {
  bg: "#08080a",
  surface: "rgba(255,255,255,0.06)",
  solid: "#17171b",
  chip: "rgba(255,255,255,0.09)",
  chipOn: "#f4f1ec",
  hover: "rgba(255,255,255,0.08)",
  line: "rgba(255,255,255,0.09)",
  text: "#f4f1ec",
  dim: "rgba(244,241,236,0.74)",
  faint: "rgba(244,241,236,0.56)",
  error: "#ff9a8f",
  /** The light of what is playing. On the web it follows the cover (see light.web.ts). */
  accent: web ? "var(--accent)" : "#ffc08a",
};

export const R = { card: 14, panel: 24, pill: 999, art: 10 };

/** Weights are real files, so one family name works everywhere. */
export const F = { text: "Readex Pro", name: "Reem Kufi" };

/** Web-only style properties (blur, masks, transitions). */
export const css = (o: Record<string, any>): any => (web ? o : null);
/** Web-only data attributes, styled in public/index.html. */
export const data = (...names: string[]): any => (web ? { dataSet: Object.fromEntries(names.map((n) => [n, "1"])) } : null);

/** Frosted glass: what's behind stays visible as light. Phones get a solid sheet. */
export const glass: any = web
  ? {
      backgroundColor: "rgba(20,20,24,0.52)",
      backdropFilter: "blur(34px) saturate(1.7)",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.09)",
      boxShadow: "0 18px 50px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.07)",
    }
  : { backgroundColor: "rgba(23,23,27,0.96)", borderWidth: 1, borderColor: C.line };
