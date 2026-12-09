import { Platform } from "react-native";
import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

type Part = { url: string; size: number };
type Native = {
  download(taskId: string, parts: Part[], headers: Record<string, string>, name: string,
    container: string, title: string, artist: string): Promise<string>;
  cancel(taskId: string): void;
  addListener(event: "progress", fn: (e: { taskId: string; done: number; total: number }) => void): EventSubscription;
};

/** null on web and in Expo Go: only the built APK has it. */
const LahnNative: Native | null = Platform.OS === "android" ? requireOptionalNativeModule<Native>("LahnNative") : null;
export default LahnNative;
