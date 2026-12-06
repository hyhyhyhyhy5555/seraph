import { Pressable, StyleSheet, View } from "react-native";

import { Card, Icon, SectionHeader, Text, type IconName } from "@/components/ui";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { radii, spacing } from "@/theme/tokens";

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

  return (
    <View style={styles.section}>
      <SectionHeader title={title} count={items.length} />
      <View style={styles.grid}>
        {items.map((item, index) => (
          <Pressable
            accessibilityHint={`${getMeta(item)} 항목 열기`}
            accessibilityLabel={item.name}
            accessibilityRole="button"
            key={item.id}
            onPress={() => onPress(item)}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
          >
            <Card padding="lg" style={styles.card}>
              <View style={styles.iconFrame}>
                <Icon name={getIcon?.(item) ?? "folder-open-outline"} color="primary" />
              </View>
              <View style={styles.copy}>
                <Text variant="caption" color="textTertiary">
                  {String(index + 1).padStart(2, "0")}
                </Text>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {item.name}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {getMeta(item)}
                </Text>
              </View>
              <Icon name="chevron-forward" size="sm" color="textTertiary" />
            </Card>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: {
    marginTop: spacing.xl
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  item: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 150
  },
  itemPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.985 }]
  },
  card: {
    alignItems: "flex-start",
    gap: spacing.md,
    minHeight: 156
  },
  iconFrame: {
    alignItems: "center",
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  copy: {
    flex: 1,
    gap: spacing.xxs,
    minWidth: 0
  }
}));
