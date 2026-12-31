import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

const web = Platform.OS === "web";

/** Full screen, with the controls fading out while the mouse rests. */
export function toggleFull() {
  if (!web) return;
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}

export function useFull(): boolean {
  return useSyncExternalStore(
    (f) => {
      if (!web) return () => {};
      document.addEventListener("fullscreenchange", f);
      return () => document.removeEventListener("fullscreenchange", f);
    },
    () => web && !!document.fullscreenElement,
    () => false,
  );
}

if (web) {
  const root = document.documentElement;
  let timer: any;
  const awake = () => {
    root.removeAttribute("data-idle");
    clearTimeout(timer);
    if (document.fullscreenElement) timer = setTimeout(() => root.setAttribute("data-idle", ""), 2500);
  };
  for (const e of ["pointermove", "pointerdown", "keydown", "fullscreenchange"]) document.addEventListener(e, awake, { passive: true });
}
