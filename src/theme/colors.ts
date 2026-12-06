import { DynamicColorIOS, Platform, type ColorValue } from "react-native";

import palette from "./palette.json";

export type ColorToken = keyof typeof palette;
export type ThemeColorScheme = "light" | "dark";
export type ThemeColors = Record<ColorToken, ColorValue>;

function createColors(scheme: ThemeColorScheme): ThemeColors {
  return Object.fromEntries(Object.entries(palette).map(([name, definition]) => {
    if (Platform.OS === "ios") return [name, DynamicColorIOS(definition)];
    if (Platform.OS === "web") return [name, `var(--seraph-${name}, ${definition.light})`];
    return [name, definition[scheme]];
  })) as ThemeColors;
}

const lightColors = createColors("light");

// Existing Android Fabric views need a changed color prop to repaint on a theme switch.
export const themeColors = {
  light: lightColors,
  dark: Platform.OS === "android" ? createColors("dark") : lightColors
};

export const webThemeColors = palette;
