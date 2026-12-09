// Google sign-in only to keep listening history across devices. No YouTube account is
// involved and nothing redirects: Android uses the system account picker, the web a
// Google popup/button. Inactive until the EXPO_PUBLIC_* keys below are set.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { history, type HistoryEntry } from "./store";

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "";
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "";
export const accountsEnabled = !!(URL && ANON && GOOGLE_WEB_CLIENT_ID);

const sb: SupabaseClient | null = accountsEnabled
  ? createClient(URL, ANON, {
      auth: {
        storage: Platform.OS === "web" ? undefined : AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

let user: User | null = null;
const subs = new Set<() => void>();
function setUser(u: User | null) {
  user = u;
  subs.forEach((f) => f());
}
export function useUser() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => user, () => user);
}

sb?.auth.getSession().then(({ data }) => {
  setUser(data.session?.user ?? null);
  if (data.session) pull();
});
sb?.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));

/** Finish sign-in with the ID token Google handed us. */
export async function signInWithGoogleToken(idToken: string) {
  if (!sb) return;
  const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: idToken });
  if (error) throw error;
  await pull();
  await pushAll();
}

/** Android: the system's Google account sheet (needs the installed APK). */
export async function signInNative() {
  let mod: any;
  try {
    mod = require("@react-native-google-signin/google-signin");
  } catch {
    throw new Error("تسجيل الدخول يعمل في التطبيق المثبّت");
  }
  const { GoogleSignin } = mod;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  await GoogleSignin.hasPlayServices();
  const r = await GoogleSignin.signIn();
  const token = r?.data?.idToken ?? r?.idToken;
  if (!token) return; // cancelled
  await signInWithGoogleToken(token);
}

export async function signOut() {
  await sb?.auth.signOut();
  if (Platform.OS !== "web") {
    try {
      await require("@react-native-google-signin/google-signin").GoogleSignin.signOut();
    } catch {}
  }
}

type Row = { video_id: string; title: string; author: string; duration: number; at: string };

/** Merge the account's history into this device's (newest wins). */
async function pull() {
  if (!sb || !user) {
    const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    if (!data.user) return;
  }
  const { data, error } = await sb!.from("history").select("video_id,title,author,duration,at").order("at", { ascending: false }).limit(300);
  if (error || !data) return;
  const remote: HistoryEntry[] = (data as Row[]).map((r) => ({ id: r.video_id, title: r.title, author: r.author, duration: r.duration, at: Date.parse(r.at) }));
  history.set((local) => {
    const m = new Map<string, HistoryEntry>();
    for (const e of [...local, ...remote]) {
      const old = m.get(e.id);
      if (!old || e.at > old.at) m.set(e.id, e);
    }
    return [...m.values()].sort((a, b) => b.at - a.at).slice(0, 300);
  });
}

function toRow(e: HistoryEntry) {
  return { video_id: e.id, title: e.title, author: e.author, duration: e.duration, at: new Date(e.at).toISOString() };
}

async function pushAll() {
  if (!sb || !user) return;
  const rows = history.get().slice(0, 300).map((e) => ({ ...toRow(e), user_id: user!.id }));
  if (rows.length) await sb.from("history").upsert(rows, { onConflict: "user_id,video_id" });
}

// Each new play goes up as one tiny row (a few hundred bytes).
let lastTop = "";
history.ready.then(() => (lastTop = history.get()[0]?.id || ""));
const unsub = { current: null as null | (() => void) };
function watch() {
  const tick = () => {
    const top = history.get()[0];
    if (!top || !sb || !user) return;
    const key = `${top.id}:${top.at}`;
    if (key === lastTop) return;
    lastTop = key;
    sb.from("history").upsert({ ...toRow(top), user_id: user.id }, { onConflict: "user_id,video_id" }).then(() => {});
  };
  const id = setInterval(tick, 4000);
  unsub.current = () => clearInterval(id);
}
if (sb) watch();
