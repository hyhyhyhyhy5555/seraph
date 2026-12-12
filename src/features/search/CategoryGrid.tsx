import { Image, Pressable, StyleSheet, View } from "react-native";

import { Icon, SectionHeader, Text, type IconName } from "@/components/ui";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

import { getProductImage } from "./products";

type NamedItem = {
  id: string;
  name: string;
};

type CategoryGridProps<T extends NamedItem> = {
  getIcon?: (item: T) => IconName;
  getMeta: (item: T) => string;
  items: T[];
  onPress: (item: T) => void;
  title: string;
};

export function CategoryGrid<T extends NamedItem>({
  getIcon,
  getMeta,
  items,
  onPress,
  title
}: CategoryGridProps<T>) {
  const styles = useStyles();
  const { width } = useResponsiveLayout();

  return (
    <View style={styles.section}>
      <SectionHeader title={title} count={items.length} />
      <View style={styles.grid}>
        {items.map((item) => {
          const image = getProductImage(item.name);
          const meta = getMeta(item);
          return (
            <Pressable
              key={item.id}
              accessibilityLabel={item.name}
              accessibilityHint={meta}
              accessibilityRole="button"
              onPress={() => onPress(item)}
              style={({ pressed }) => [styles.item, getIcon && width >= 560 && styles.major, pressed && styles.itemPressed]}
            >
              {image ? (
                <Image source={image} style={styles.image} resizeMode="contain" accessible={false} />
              ) : (
                <View style={styles.iconFrame}>
                  <Icon name={getIcon?.(item) ?? "folder-open-outline"} color="primary" size="lg" />
                </View>
              )}
              <View style={styles.copy}>
                <Text variant="bodyStrong">{item.name}</Text>
                <Text variant="caption" color="textSecondary">{meta}</Text>
              </View>
              <Icon name="chevron-forward" size="sm" color="textTertiary" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: { marginTop: spacing.xl },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  major: { flexBasis: "45%" },
  item: {
    alignItems: "center",
    flexBasis: 255,
    flexGrow: 1,
    maxWidth: "100%",
    flexDirection: "row",
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.sm
  },
  itemPressed: { backgroundColor: colors.primarySoft, transform: [{ scale: 0.985 }] },
  iconFrame: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  image: { width: 54, height: 54, borderRadius: radii.lg, backgroundColor: "#fff" },
  copy: { flex: 1, gap: spacing.xxs, minWidth: 0 }
}));
