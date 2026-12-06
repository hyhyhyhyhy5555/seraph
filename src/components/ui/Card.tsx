import { StyleSheet, View, type ViewProps } from "react-native";

import { createThemedStyles } from "@/theme/ThemeProvider";
import { radii, shadows, spacing } from "@/theme/tokens";

type CardProps = ViewProps & {
  padding?: "none" | "sm" | "md" | "lg";
  variant?: "outlined" | "elevated" | "tinted";
};

export function Card({
  padding = "md",
  variant = "outlined",
  style,
  ...props
}: CardProps) {
  const styles = useStyles();
  return (
    <View
      {...props}
      style={[
        styles.base,
        styles[variant],
        padding !== "none" && styles[`padding_${padding}`],
        style
      ]}
    />
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  base: {
    borderRadius: radii.md
  },
  outlined: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1
  },
  elevated: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    ...shadows.card
  },
  tinted: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1
  },
  padding_sm: {
    padding: spacing.sm
  },
  padding_md: {
    padding: spacing.md
  },
  padding_lg: {
    padding: spacing.lg
  }
}));
