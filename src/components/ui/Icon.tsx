import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

import type { ColorToken } from "@/theme/colors";
import { useThemeColors } from "@/theme/ThemeProvider";
import { useHydrated } from "@/theme/responsive";

export type IconName = keyof typeof Ionicons.glyphMap;
export type IconSize = "sm" | "md" | "lg" | "xl";

const iconSizes: Record<IconSize, number> = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28
};

export type IconProps = {
  color?: ColorToken;
  name: IconName;
  size?: IconSize | number;
};

export function Icon({ name, size = "md", color = "textSecondary" }: IconProps) {
  const colors = useThemeColors();
  const pixels = typeof size === "number" ? size : iconSizes[size];
  if (!useHydrated()) return <View style={{ width: pixels, height: pixels }} />;
  return (
    <Ionicons
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      name={name}
      size={pixels}
      color={colors[color] as string}
    />
  );
}
