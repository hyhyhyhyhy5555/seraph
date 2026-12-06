import { StyleSheet, View } from "react-native";

import { useThemeColors } from "@/theme/ThemeProvider";
import { radii, spacing } from "@/theme/tokens";

import { Text } from "./Text";

type BadgeTone = "accent" | "neutral" | "success" | "warning";

type BadgeProps = {
  label: string;
  tone?: BadgeTone;
};

const toneStyles = {
  accent: { backgroundColor: "primarySoft", color: "primary" },
  neutral: { backgroundColor: "surfaceSubtle", color: "textSecondary" },
  success: { backgroundColor: "successSoft", color: "success" },
  warning: { backgroundColor: "warningSoft", color: "warning" }
} as const;

export function Badge({ label, tone = "accent" }: BadgeProps) {
  const colors = useThemeColors();
  const toneStyle = toneStyles[tone];

  return (
    <View style={[styles.base, { backgroundColor: colors[toneStyle.backgroundColor] }]}>
      <Text variant="caption" color={toneStyle.color} style={styles.text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: "flex-start",
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6
  },
  text: {
    fontWeight: "700"
  }
});
