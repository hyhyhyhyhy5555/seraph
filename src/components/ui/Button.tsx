import type { ComponentProps } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";

import { useThemeColors } from "@/theme/ThemeProvider";
import { radii, sizes, spacing } from "@/theme/tokens";

import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = Omit<ComponentProps<typeof Pressable>, "children" | "style"> & {
  label: string;
  labelStyle?: StyleProp<TextStyle>;
  leadingIcon?: IconName;
  loading?: boolean;
  size?: ButtonSize;
  trailingIcon?: IconName;
  variant?: ButtonVariant;
  style?: StyleProp<ViewStyle>;
};

const palette = {
  primary: {
    background: "signal",
    border: "signal",
    text: "signalInk",
    icon: "signalInk"
  },
  secondary: {
    background: "surfaceRaised",
    border: "borderStrong",
    text: "text",
    icon: "primary"
  },
  ghost: {
    background: "transparent",
    border: "transparent",
    text: "textSecondary",
    icon: "textSecondary"
  },
  link: {
    background: "transparent",
    border: "transparent",
    text: "primary",
    icon: "primary"
  }
} as const;

export function Button({
  label,
  labelStyle,
  leadingIcon,
  loading = false,
  size = "md",
  trailingIcon,
  variant = "primary",
  disabled,
  accessibilityLabel,
  style,
  ...props
}: ButtonProps) {
  const colors = useThemeColors();
  const isDisabled = disabled || loading;
  const variantPalette = palette[variant];

  return (
    <Pressable
      {...props}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        {
          backgroundColor: variantPalette.background === "transparent" ? "transparent" : colors[variantPalette.background],
          borderColor: variantPalette.border === "transparent" ? "transparent" : colors[variantPalette.border]
        },
        pressed && styles.pressed,
        isDisabled && styles.disabled,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[variantPalette.text]} size="small" />
      ) : (
        <View style={styles.content}>
          {leadingIcon ? <Icon name={leadingIcon} size="sm" color={variantPalette.icon} /> : null}
          <Text color={variantPalette.text} style={[styles.label, labelStyle]} variant={size === "sm" ? "label" : "bodyStrong"}>
            {label}
          </Text>
          {trailingIcon ? <Icon name={trailingIcon} size="sm" color={variantPalette.icon} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: sizes.touchTarget
  },
  sm: {
    paddingHorizontal: spacing.sm
  },
  md: {
    minHeight: sizes.control,
    paddingHorizontal: spacing.md
  },
  lg: {
    minHeight: sizes.controlLarge,
    paddingHorizontal: spacing.lg
  },
  label: { flexShrink: 1, textAlign: "center" },
  content: {
    maxWidth: "100%",
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs
  },
  pressed: {
    opacity: 0.74,
    transform: [{ scale: 0.98 }]
  },
  disabled: {
    opacity: 0.45
  }
});
