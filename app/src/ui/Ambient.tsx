import type { ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { thumb } from "../yt/yt.js";
import { settings } from "../store";
import { useArt } from "./light";

/** The room's light: the cover, blurred, behind the whole app. */
export function Ambient({ strong }: { strong?: boolean }) {
  const id = useArt();
  if (!id || settings.use().light === "off") return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={{ uri: thumb(id, "small") }} blurRadius={30} resizeMode="cover"
        style={[StyleSheet.absoluteFill, { opacity: strong ? 0.7 : 0.4, transform: [{ scale: 1.5 }] }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(8,8,10,0.5)" }]} />
    </View>
  );
}

/** The picture itself; on the web its light spills around it. */
export function Echo({ children }: { children: ReactNode; ratio?: number }) {
  return <View>{children}</View>;
}
