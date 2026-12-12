import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { Brand, Button, Cloud, Icon, Text } from "@/components/ui";
import { completeLanding } from "@/lib/launchPreferences";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { getGuideLayout, useResponsiveLayout } from "@/theme/responsive";
import { sizes, spacing } from "@/theme/tokens";

export default function LandingScreen() {
  const styles = useStyles();
  const router = useRouter();
  const window = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const height = window.height - insets.top - insets.bottom;
  const { split, large, dense } = getGuideLayout(width, height);

  async function enterApp(path: "/" | "/chat") {
    await completeLanding().catch(() => undefined);
    router.replace(path);
  }

  return (
    <SafeAreaView style={styles.page} edges={["left", "right", "bottom"]}>
      <ScrollView contentContainerStyle={[styles.content, split && styles.wide]}>
        <SafeAreaView
          edges={["top"]}
          style={[styles.hero, split ? styles.heroWide : { minHeight: height * (dense ? 0.42 : 0.46) }]}
        >
          <View style={[styles.yellow, split ? styles.yellowWide : styles.yellowTop]} />
          <View style={[styles.yellow, split ? styles.sideCurve : styles.bottomCurve]} />
          <View style={[styles.nav, large && styles.navWide, dense && styles.denseNav]}>
            <Brand onYellow large={large} />
            <Pressable
              accessibilityRole="button"
              onPress={() => void enterApp("/")}
              style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
            >
              <Text variant="label" color="signalInk">바로 시작</Text>
              <Icon name="arrow-forward" size="sm" color="signalInk" />
            </Pressable>
          </View>
          <View style={[styles.mascot, dense && styles.denseMascot]}>
            <Cloud style={{ width: split ? "85%" : "72%", maxWidth: dense ? Math.min(300, height * 0.4) : large ? 480 : 330 }} />
          </View>
        </SafeAreaView>

        <View style={[styles.intro, dense && styles.denseIntro]}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" variant="display" style={[styles.title, large && styles.titleWide, dense && styles.denseTitle]}>
              설명서에서{"\n"}답을 찾아드려요
            </Text>
            <Text color="textSecondary" style={[styles.description, large && styles.descriptionWide, dense && styles.denseDescription]}>
              제품을 고르고 사용법을 물어보세요.{"\n"}답변과 함께 설명서 출처를 보여드려요.
            </Text>
            <Button
              label="설명서 찾기"
              size="lg"
              trailingIcon="arrow-forward"
              onPress={() => void enterApp("/")}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => void enterApp("/chat")}
              style={({ pressed }) => [styles.ask, pressed && styles.pressed]}
            >
              <Icon name="sparkles" color="ai" />
              <Text variant="bodyStrong">AI에게 질문하기</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  page: { backgroundColor: colors.background, flex: 1 },
  content: { flexGrow: 1 },
  wide: { flexDirection: "row" },
  hero: { overflow: "hidden" },
  heroWide: { width: "44%" },
  yellow: { position: "absolute", backgroundColor: colors.signal },
  yellowTop: { top: 0, bottom: 32, width: "100%" },
  yellowWide: { top: 0, bottom: 0, left: 0, width: "92.2%" },
  bottomCurve: {
    alignSelf: "center",
    bottom: 0,
    width: "100%",
    height: 64,
    borderRadius: "50%"
  },
  sideCurve: {
    right: 0,
    top: 0,
    height: "100%",
    width: "16%",
    borderRadius: "50%"
  },
  nav: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md
  },
  navWide: { paddingHorizontal: "10%", paddingTop: spacing.xxl },
  denseNav: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  skip: { alignItems: "center", flexDirection: "row", gap: spacing.xxs, minHeight: sizes.touchTarget },
  pressed: { opacity: 0.58 },
  mascot: {
    alignItems: "center",
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: spacing.xl,
    paddingBottom: spacing.xxxl
  },
  denseMascot: { paddingTop: spacing.sm, paddingBottom: spacing.xl },
  intro: {
    alignItems: "center",
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl
  },
  denseIntro: { paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  copy: { width: "100%", maxWidth: 410 },
  title: { textAlign: "center", fontSize: 34, lineHeight: 42, letterSpacing: -1.7 },
  titleWide: { textAlign: "left", fontSize: 51, lineHeight: 62, letterSpacing: -2.6 },
  denseTitle: { fontSize: 29, lineHeight: 35 },
  description: {
    textAlign: "center",
    marginTop: spacing.md,
    marginBottom: spacing.xl,
    fontSize: 16,
    lineHeight: 25
  },
  descriptionWide: { textAlign: "left", fontSize: 19, lineHeight: 29, marginBottom: spacing.xxl },
  denseDescription: { fontSize: 15, lineHeight: 22, marginTop: spacing.sm, marginBottom: spacing.md },
  ask: {
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: sizes.control,
    marginTop: spacing.sm
  }
}));
