import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from "react-native";
import { F } from "./theme";

const base = { fontFamily: F.text };
const ltr = { writingDirection: "ltr" as const };
/** Does it open in Latin? Then it reads left to right and is cut at its own end, even
 *  though it sits on the right like everything else. */
const latin = (t: unknown) => typeof t === "string" && /^[^A-Za-zÀ-ɏ\u0590-\u08ff]*[A-Za-zÀ-ɏ]/.test(t);

export const Text = (p: TextProps) => <RNText {...p} style={[base, p.style, latin(p.children) && ltr]} />;
export const TextInput = (p: TextInputProps) => <RNTextInput {...p} style={[base, p.style]} />;
