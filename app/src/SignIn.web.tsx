import { useEffect, useRef, useState } from "react";
import { accountsEnabled, GOOGLE_WEB_CLIENT_ID, signInWithGoogleToken, signOut, useUser } from "./account";

// Google's own button: a popup, the page never leaves. The script loads only here.
let gis: Promise<any> | null = null;
function loadGis() {
  gis ??= new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => ok((window as any).google);
    s.onerror = fail;
    document.head.appendChild(s);
  });
  return gis;
}

export default function SignIn() {
  const user = useUser();
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!accountsEnabled || user || !box.current) return;
    loadGis()
      .then((google) => {
        google.accounts.id.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          ux_mode: "popup",
          callback: (r: { credential: string }) => signInWithGoogleToken(r.credential).catch((e) => setErr(e.message)),
        });
        google.accounts.id.renderButton(box.current, { theme: "filled_black", size: "medium", shape: "pill", text: "signin", locale: "ar" });
      })
      .catch(() => setErr("تعذر الوصول إلى Google"));
  }, [user]);

  if (!accountsEnabled) return null;
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", padding: "0 16px 6px", gap: 8 }}>
      <span style={{ color: err ? "#f88" : "#9a9aa8", fontSize: 12, textAlign: "right" }}>
        {err || (user ? `السجل محفوظ في ${user.email}` : "سجّل الدخول لحفظ السجل")}
      </span>
      {user ? (
        <button onClick={() => signOut()} style={{ background: "#2a2a33", color: "#f2f2f5", border: 0, borderRadius: 14, padding: "6px 12px" }}>خروج</button>
      ) : (
        <div ref={box} />
      )}
    </div>
  );
}
