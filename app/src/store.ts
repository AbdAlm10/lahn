import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/** A tiny persisted store: one JSON value per key, shared by every screen. */
export function createStore<T>(key: string, initial: T) {
  let value = initial;
  const subs = new Set<() => void>();
  const ready = AsyncStorage.getItem(key)
    .then((s) => {
      if (s) value = { ...(initial as object), ...JSON.parse(s) } as T;
      if (Array.isArray(initial) && s) value = JSON.parse(s);
      subs.forEach((f) => f());
    })
    .catch(() => {});
  return {
    ready,
    get: () => value,
    set(next: T | ((v: T) => T)) {
      value = typeof next === "function" ? (next as (v: T) => T)(value) : next;
      subs.forEach((f) => f());
      AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
    },
    use(): T {
      return useSyncExternalStore(
        (f) => (subs.add(f), () => subs.delete(f)),
        () => value,
        () => value,
      );
    },
  };
}

export type Settings = {
  /** Audio quality: low ~48 kbps (saves data), high ~130 kbps. */
  audio: "low" | "high";
  /** Video playback height (downloads pick their own). */
  videoHeight: number;
  /** Android: an optional address of a shared صدى (desktop/web.js) for when YouTube can't be reached directly. */
  server: string;
  key: string;
  /** Cinematic lighting: moves with the sound, stays calm, or off. */
  light: "live" | "calm" | "off";
  /** 0..1; computers only (phones have buttons for it). */
  volume: number;
};

export const settings = createStore<Settings>("settings", {
  audio: "low",
  videoHeight: 360,
  server: "",
  key: "",
  light: "live",
  volume: 1,
});

export type Track = { id: string; title: string; author: string; duration: number };
export type HistoryEntry = Track & { at: number };
export const history = createStore<HistoryEntry[]>("history", []);

export function addHistory(t: Track) {
  history.set((h) => [{ ...t, at: Date.now() }, ...h.filter((x) => x.id !== t.id)].slice(0, 300));
}

export const liked = createStore<HistoryEntry[]>("liked", []);
export function toggleLike(t: Track) {
  liked.set((l) => (l.some((x) => x.id === t.id) ? l.filter((x) => x.id !== t.id) : [{ ...t, at: Date.now() }, ...l]));
}

export type Download = Track & { uri: string; kind: "audio" | "video"; height?: number; at: number };
export const downloads = createStore<Download[]>("downloads", []);
