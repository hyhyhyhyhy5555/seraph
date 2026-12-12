import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

import { Brand, Cloud } from "./Brand";
import { Text } from "./Text";

type ScreenHeaderProps = {
  action?: ReactNode;
  description: string;
  title: string;
};

export function ScreenHeader({ action, description, title }: ScreenHeaderProps) {
  const styles = useStyles();
  const { width, height, isCompact, isFoldable } = useResponsiveLayout();
  const narrow = isCompact || isFoldable;
  const short = height < 500;
  return (
    <View style={[styles.panel, narrow && styles.compact, short && styles.short]}>
      {(!short || action) && (
        <View style={styles.row}>
          <Brand onYellow />
          {action}
        </View>
      )}
      <View style={styles.copy}>
        <Text accessibilityRole="header" variant={width < 340 || short ? "title" : "display"} color="signalInk">{title}</Text>
        <Text style={styles.description} color="signalInk">{description}</Text>
      </View>
      <Cloud style={[styles.mascot, narrow && styles.smallMascot, short && styles.shortMascot]} />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  panel: {
    backgroundColor: colors.signal, borderRadius: radii.xl, overflow: "hidden",
    paddingHorizontal: 36, paddingVertical: spacing.xl, marginBottom: spacing.xl, gap: spacing.xl
  },
  compact: { paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, gap: spacing.lg, marginBottom: spacing.lg },
  short: { paddingVertical: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  copy: { gap: 6, width: "71%", maxWidth: 600 },
  description: { lineHeight: 22, opacity: 0.82 },
  mascot: { position: "absolute", width: "25%", maxWidth: 178, right: "4%", bottom: -4 },
  smallMascot: { width: "33%", right: "1%", bottom: -2 },
  shortMascot: { maxWidth: 132 }
}));
