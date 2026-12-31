import { useSyncExternalStore } from "react";

// Android: the light is the blurred cover (Ambient.tsx). The web version paints it live.
let id = "";
const subs = new Set<() => void>();
/** What lights the room: a video id. */
export function setArt(next: string) {
  if (next === id || !next) return;
  id = next;
  subs.forEach((f) => f());
}
export function useArt() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => id, () => id);
}
export function setVideo(_: unknown) {}
export function sound(_: number[], __: number) {}
export function setLive(_: boolean) {}
