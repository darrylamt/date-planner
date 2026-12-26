import { Clipboard } from "react-native";

/**
 * Put words on the clipboard.
 *
 * React Native's own, because the phones in use already have it: the Expo
 * module would need a new build. It is due to leave React Native, and the
 * typecheck will say so when it does; by then a build with expo-clipboard
 * should be out.
 */
export function copyText(text: string): boolean {
  try {
    Clipboard.setString(text);
    return true;
  } catch {
    return false;
  }
}
