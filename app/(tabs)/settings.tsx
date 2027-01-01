import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, Screen, ScreenHeader, Text, type IconName } from "@/components/ui";
import { createThemedStyles, useTheme, type ThemePreference } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

const themeOptions: { id: ThemePreference; label: string; icon: IconName }[] = [
  { id: "system", label: "시스템 설정", icon: "phone-portrait-outline" },
  { id: "light", label: "라이트", icon: "sunny-outline" },
  { id: "dark", label: "다크", icon: "moon-outline" }
];

const serviceLinks = [
  { href: "/landing", title: "세라프 사용법 다시 보기", icon: "book-outline" },
  { href: "/privacy", title: "개인정보와 데이터 보관 안내", icon: "shield-checkmark-outline" },
  { href: "/support", title: "도움말 및 문의", icon: "help-circle-outline" }
] as const;

export default function SettingsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { preference, setPreference } = useTheme();
  const { width, height } = useResponsiveLayout();
  const stacked = width < 340;
  const short = height < 500;

  return (
    <Screen scroll hasBottomTab contentContainerStyle={styles.page}>
      <ScreenHeader title="설정" description="눈에 편한 화면을 골라 보세요." />
      <View style={[styles.section, short && styles.shortSection]}>
        <Text variant="title" accessibilityRole="header">화면 모드</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="화면 모드" style={[styles.optionList, !stacked && styles.tiles]}>
          {themeOptions.map((option) => {
            const selected = preference === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => void setPreference(option.id)}
                style={({ pressed }) => [
                  styles.option, stacked ? styles.rowOption : styles.tileOption, short && styles.shortOption,
                  selected && styles.optionSelected, pressed && styles.pressed
                ]}
              >
                <View style={[styles.icon, selected && styles.iconSelected]}>
                  <Icon name={option.icon} color={selected ? "signalInk" : "primary"} size="lg" />
                </View>
                <Text variant="bodyStrong" style={stacked ? styles.rowLabel : styles.label}>{option.label}</Text>
                <Icon name={selected ? "checkmark-circle" : "ellipse-outline"} color={selected ? "primary" : "textTertiary"} />
              </Pressable>
            );
          })}
        </View>
        <Text color="textSecondary">시스템 설정을 선택하면 기기의 화면 모드에 맞춰 바뀌어요.</Text>
      </View>

      <Text variant="title" accessibilityRole="header">서비스 안내</Text>
      {serviceLinks.map(({ href, title, icon }) => (
        <Pressable key={href} accessibilityRole="button"
          onPress={() => router.push(href)}
          style={({ pressed }) => [styles.intro, pressed && styles.pressed]}
        >
          <View style={styles.icon}>
            <Icon name={icon} color="primary" />
          </View>
          <Text variant="bodyStrong" style={styles.introTitle}>{title}</Text>
          <Icon name="chevron-forward" color="textTertiary" />
        </Pressable>
      ))}
    </Screen>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  page: { maxWidth: 800 },
  section: { gap: spacing.md, marginBottom: spacing.xxl },
  shortSection: { gap: spacing.sm, marginBottom: spacing.lg },
  optionList: { gap: spacing.xs },
  tiles: { flexDirection: "row" },
  option: {
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radii.xl,
    borderWidth: 2,
    gap: spacing.sm,
    justifyContent: "space-between"
  },
  tileOption: { flex: 1, paddingHorizontal: spacing.xxs, paddingVertical: spacing.lg },
  rowOption: { flexDirection: "row", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  shortOption: { paddingVertical: spacing.xs, gap: spacing.xxs },
  optionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.signal },
  icon: {
    alignItems: "center",
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.pill,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  iconSelected: { backgroundColor: colors.signal },
  label: { textAlign: "center" },
  rowLabel: { flex: 1 },
  intro: { alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.md },
  introTitle: { flex: 1 },
  pressed: { opacity: 0.7 }
}));
