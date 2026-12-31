import { Linking, Platform } from "react-native";
import { useSyncExternalStore } from "react";
import LahnNative from "../modules/lahn-native";
import { downloadParts, serverDownload, viaServer } from "./api";
import { downloads, type Track } from "./store";

export type Choice = { kind: "audio"; quality: "low" | "high" } | { kind: "video"; height: number };
export type Task = { key: string; track: Track; choice: Choice; progress: number; status: "run" | "merge" | "done" | "error"; error?: string };

let tasks: Task[] = [];
const subs = new Set<() => void>();
function update(key: string, p: Partial<Task>) {
  tasks = tasks.map((t) => (t.key === key ? { ...t, ...p } : t));
  subs.forEach((f) => f());
}
export function useTasks() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => tasks, () => tasks);
}

if (LahnNative) {
  LahnNative.addListener("progress", (e) => update(e.taskId, { progress: e.total ? e.done / e.total : 0, status: e.done >= e.total ? "merge" : "run" }));
}

function fileName(t: Track, c: Choice, ext: string) {
  const clean = t.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return `${clean}${c.kind === "video" ? ` ${c.height}p` : ""}.${ext}`;
}

function keep({ id, title, author, duration }: Track, choice: Choice, uri: string) {
  const height = choice.kind === "video" ? choice.height : undefined;
  downloads.set((d) => [{ id, title, author, duration, uri, kind: choice.kind, height, at: Date.now() }, ...d.filter((x) => x.uri !== uri)]);
}

/** Can this build save files on its own? (Expo Go can't: it lacks the native part.) */
export const canDownload = Platform.OS === "web" || !!LahnNative || viaServer();

export async function startDownload(track: Track, choice: Choice) {
  const key = `${track.id}-${choice.kind}-${choice.kind === "video" ? choice.height : choice.quality}-${Date.now()}`;
  tasks = [{ key, track, choice, progress: 0, status: "run" }, ...tasks];
  subs.forEach((f) => f());
  const opt = choice.kind === "video" ? { height: choice.height } : { quality: choice.quality };
  try {
    if (viaServer()) {
      const { url, saved } = await serverDownload(track.id, choice.kind, opt, (p, merging) => update(key, { progress: p, status: merging ? "merge" : "run" }));
      if (Platform.OS === "web" && saved) keep(track, choice, url);
      else if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = url;
        a.download = "";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        Linking.openURL(url); // the phone's browser saves it
      }
      update(key, { progress: 1, status: "done" });
      return;
    }
    if (!LahnNative) throw new Error("التنزيل يعمل في التطبيق المثبّت (APK)");
    const { parts, container, headers } = await downloadParts(track.id, choice.kind, opt);
    const uri = await LahnNative.download(key, parts, headers, fileName(track, choice, container), container, track.title, track.author);
    keep(track, choice, uri);
    update(key, { progress: 1, status: "done" });
  } catch (e: any) {
    update(key, { status: "error", error: e?.message || "فشل التنزيل" });
  }
}

export function cancelDownload(key: string) {
  LahnNative?.cancel(key);
  tasks = tasks.filter((t) => t.key !== key);
  subs.forEach((f) => f());
}
