import { DynamicColorIOS, Platform, PlatformColor, type ColorValue } from "react-native";

import palette from "./palette.json";

export type ColorToken = keyof typeof palette;
export type ThemeColorScheme = "light" | "dark";

function adaptive(name: string, definition: Record<ThemeColorScheme, string>): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light: definition.light, dark: definition.dark });
  // Theme attributes backed by a ColorStateList can resolve to transparent in Fabric.
  if (Platform.OS === "android") {
    return PlatformColor(`@color/seraph_${name.toLowerCase()}`, { fallback: definition.light });
  }
  if (Platform.OS === "web") return `var(--seraph-${name}, ${definition.light})`;
  return definition.light;
}

export const colors = Object.fromEntries(
  Object.entries(palette).map(([name, definition]) => [name, adaptive(name, definition)])
) as Record<ColorToken, ColorValue>;

export const webThemeColors = palette;
