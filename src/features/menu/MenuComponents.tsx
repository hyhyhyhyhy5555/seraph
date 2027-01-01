import { Link, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, Text, type IconName } from "@/components/ui";
import type { LibraryStats } from "@/lib/api";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, sizes, spacing } from "@/theme/tokens";

export type MenuItemData = {
  href: Href & string;
  icon: IconName;
  title: string;
};

export function MenuList({ items }: { items: MenuItemData[] }) {
  const styles = useStyles();
  const { width, height } = useResponsiveLayout();
  const grid = width >= 640;
  return (
    <View style={grid && styles.grid}>
      {items.map(({ href, icon, title }) => (
        <Link key={href} href={href} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={title} style={grid && styles.cell}>
            {({ pressed }) => (
              <View style={[styles.menuItem, width < 340 && styles.narrowItem, height < 500 && styles.shortItem, pressed && styles.pressed]}>
                <View style={[styles.menuIcon, (pressed || href === "/chat") && styles.activeIcon]}>
                  <Icon name={icon} color={pressed || href === "/chat" ? "signalInk" : "primary"} size="lg" />
                </View>
                <Text variant="heading" style={styles.itemTitle}>{title}</Text>
                <Icon name="chevron-forward" color="textTertiary" />
              </View>
            )}
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

export function AppSummaryCard({ stats, failed }: { stats?: LibraryStats; failed: boolean }) {
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.summary}>
      {stats ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={({ pressed }) => [styles.summaryRow, pressed && styles.pressed]}
          >
            <Text variant="label" color="textSecondary" style={styles.itemTitle}>
              설명서 {stats.manualCount.toLocaleString()}개
              {stats.aiReadyCount != null ? ` · 질문 가능 ${stats.aiReadyCount.toLocaleString()}개` : null}
            </Text>
            <Icon name={expanded ? "chevron-up" : "chevron-down"} size="sm" />
          </Pressable>
          {expanded ? (
            <Text color="textSecondary" style={styles.details}>
              제품군 {stats.categoryCount.toLocaleString()}개에 설명서가 등록돼 있어요. 답변 아래 출처를 누르면 원문을 확인할 수 있어요.
            </Text>
          ) : null}
        </>
      ) : (
        <Text variant="label" color="textSecondary" style={styles.status}>
          {failed ? "설명서 수를 불러오지 못했어요." : "등록된 설명서를 확인하고 있어요."}
        </Text>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  cell: { width: "48%" },
  menuItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.md
  },
  narrowItem: { gap: spacing.xs, paddingHorizontal: 0 },
  shortItem: { paddingVertical: spacing.xs },
  menuIcon: {
    alignItems: "center",
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.lg,
    height: 48,
    justifyContent: "center",
    width: 48
  },
  activeIcon: { backgroundColor: colors.signal, borderRadius: radii.pill },
  itemTitle: { flex: 1 },
  pressed: { opacity: 0.65 },
  summary: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.lg,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs
  },
  summaryRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: sizes.touchTarget
  },
  details: { paddingBottom: spacing.sm },
  status: { paddingVertical: spacing.sm }
}));
