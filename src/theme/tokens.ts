import { Platform } from "react-native";

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 40,
  xxxl: 56
} as const;

export const radii = {
  xxs: 4,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 26,
  pill: 999
} as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 41, fontWeight: "800", letterSpacing: -1.6 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700", letterSpacing: -1.05 },
  heading: { fontSize: 19, lineHeight: 27, fontWeight: "700", letterSpacing: -0.7 },
  body: { fontSize: 16, lineHeight: 25, fontWeight: "400", letterSpacing: -0.35 },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5 },
  label: { fontSize: 15, lineHeight: 21, fontWeight: "600", letterSpacing: -0.38 },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: "500", letterSpacing: -0.24 }
} as const;

export const sizes = {
  touchTarget: 44,
  control: 48,
  controlLarge: 56,
  contentMaxWidth: 1080,
  navigationRail: 194
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: "transparent",
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0
    },
    android: { elevation: 0 },
    default: {
      boxShadow: "none"
    }
  }) ?? {}
} as const;
