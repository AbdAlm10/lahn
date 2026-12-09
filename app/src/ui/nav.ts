import { useSyncExternalStore } from "react";

export type Route =
  | { page: "home" }
  | { page: "explore" }
  | { page: "library"; tab?: "history" | "liked" | "downloads" }
  | { page: "search"; q: string }
  | { page: "mood"; title: string; q: string }
  | { page: "playlist"; id: string; title?: string }
  | { page: "settings" };

let stack: Route[] = [{ page: "home" }];
let at = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function go(r: Route) {
  stack = [...stack.slice(0, at + 1), r];
  at = stack.length - 1;
  emit();
}
/** Switch section from the sidebar / bottom bar (a fresh start, like ytm-rs). */
export function section(r: Route) {
  if (stack[at].page === r.page && r.page !== "search") return;
  go(r);
}
export function back() {
  if (at > 0) {
    at--;
    emit();
  }
}
export function forward() {
  if (at < stack.length - 1) {
    at++;
    emit();
  }
}
export const canBack = () => at > 0;
export const canForward = () => at < stack.length - 1;

let snap = { route: stack[0], at: 0 };
export function useRoute() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => {
      if (snap.route !== stack[at] || snap.at !== at) snap = { route: stack[at], at };
      return snap;
    },
  ).route;
}
