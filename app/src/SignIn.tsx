import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { accountsEnabled, signInNative, signOut, useUser } from "./account";

/** Android: one button, the system's Google account sheet, back in the app. */
export default function SignIn() {
  const user = useUser();
  const [err, setErr] = useState("");
  if (!accountsEnabled) return null;
  return (
    <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 6 }}>
      <Text style={{ color: err ? "#f88" : "#9a9aa8", fontSize: 12, flex: 1, textAlign: "right" }}>
        {err || (user ? `السجل محفوظ في ${user.email}` : "سجّل الدخول بحساب Google لحفظ السجل")}
      </Text>
      <Pressable
        onPress={() => (user ? signOut() : signInNative()).catch((e) => setErr(e?.message || "تعذر تسجيل الدخول"))}
        style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: user ? "#2a2a33" : "#f2f2f5" }}>
        <Text style={{ color: user ? "#f2f2f5" : "#000", fontSize: 13 }}>{user ? "خروج" : "Google"}</Text>
      </Pressable>
    </View>
  );
}
