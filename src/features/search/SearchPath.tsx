import { Pressable, StyleSheet, View } from "react-native";

import { Icon, Text } from "@/components/ui";
import type { Category } from "@/lib/api";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { radii, sizes, spacing } from "@/theme/tokens";

type SearchPathProps = {
  onMajor: () => void;
  onReset: () => void;
  onSub: () => void;
  selectedMajor: Category | null;
  selectedManufacturerName: string | null;
  selectedSub: Category | null;
};

export function SearchPath({
  onMajor,
  onReset,
  onSub,
  selectedMajor,
  selectedManufacturerName,
  selectedSub
}: SearchPathProps) {
  const styles = useStyles();
  const steps: { name: string; onPress?: () => void }[] = [{ name: "전체", onPress: onReset }];
  if (selectedMajor) steps.push({ name: selectedMajor.name, onPress: onMajor });
  if (selectedSub) steps.push({ name: selectedSub.name, onPress: onSub });
  if (selectedManufacturerName) steps.push({ name: selectedManufacturerName });

  return (
    <View accessibilityLabel="선택한 카테고리 경로" style={styles.container}>
      {steps.map(({ name, onPress }, index) => {
        const current = index === steps.length - 1;
        return (
          <View key={index} style={styles.step}>
            {index > 0 && <Icon name="chevron-forward" size={14} color="textTertiary" />}
            <Pressable
              accessibilityRole={onPress ? "button" : "text"}
              accessibilityState={{ selected: current }}
              accessibilityLabel={name}
              disabled={!onPress}
              onPress={onPress}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <View style={[styles.label, current && styles.selected]}>
                {index === 0 && <Icon name="grid-outline" size="sm" color={current ? "primary" : "textSecondary"} />}
                <Text variant="label" color={current ? "primary" : "textSecondary"} style={styles.text}>
                  {name}
                </Text>
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  container: { flexDirection: "row", flexWrap: "wrap", marginTop: spacing.sm },
  step: { alignItems: "center", flexDirection: "row", maxWidth: "100%" },
  link: { flexShrink: 1, justifyContent: "center", minHeight: sizes.touchTarget },
  label: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xxs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs
  },
  selected: { backgroundColor: colors.primarySoft, borderRadius: radii.pill },
  text: { flexShrink: 1 },
  pressed: { opacity: 0.62 }
}));
