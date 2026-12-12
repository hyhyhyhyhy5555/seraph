import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Brand, Button, Cloud, Icon, IconButton, Text } from "@/components/ui";
import { HomeSearch } from "@/features/search/HomeSearch";
import { products } from "@/features/search/products";
import { createThemedStyles, useTheme } from "@/theme/ThemeProvider";
import { getGuideLayout, useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

export default function HomeScreen() {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useResponsiveLayout();
  const width = window.width - insets.left - insets.right;
  const height = window.height - insets.top - insets.bottom;
  const { split, large, dense, titleSize, tileSize } = getGuideLayout(width, height);
  const [help, setHelp] = useState(false);
  const aiBySearch = split && height < 362;
  const ai = (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate("/chat")}
      style={[styles.ai, large && styles.wideAi, dense && styles.denseAi]}
    >
      <Icon name="sparkles-outline" color={aiBySearch ? "signalInk" : "ai"} size={23} />
      <Text variant="bodyStrong" color={aiBySearch ? "signalInk" : "text"} style={{ flexShrink: 1, fontSize: large ? 19 : 17 }}>
        AI로 설명서 찾기
      </Text>
      <Icon name="arrow-forward" color={aiBySearch ? "signalInk" : "text"} />
    </Pressable>
  );

  return (
    <ScrollView
      style={styles.page}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[styles.content, split && styles.split, { paddingBottom: insets.bottom }]}
    >
      <View style={[styles.hero, {
        paddingTop: insets.top, paddingLeft: insets.left, paddingRight: split ? 0 : insets.right,
        width: split ? width * 0.44 + insets.left : "100%"
      }]}>
        <View pointerEvents="none" style={[styles.yellow, split ? styles.sideFill : styles.topFill]} />
        <View pointerEvents="none" style={[styles.yellow, styles.curve, split ? styles.sideCurve : styles.bottomCurve]} />
        <View style={[styles.inner, dense && styles.denseInner, split && styles.sideInner, split && width <= 1150 && styles.medium]}>
          <View style={[styles.nav, dense && styles.denseNav, split && styles.sideNav, split && { top: dense ? 8 : Math.min(60, height * 0.05) }]}>
            <Brand onYellow large={large} />
            <View style={styles.actions}>
              {aiBySearch && <IconButton icon="help-circle-outline" accessibilityLabel="모델명 확인 방법" color="signalInk" onPress={() => setHelp(true)} />}
              <IconButton icon="menu" iconSize={26} accessibilityLabel="메뉴 열기" color="signalInk" onPress={() => router.navigate("/menu")} />
            </View>
          </View>
          <View style={styles.welcome}>
            <View>
              <Text
                accessibilityRole="header"
                color="signalInk"
                variant="display"
                style={{
                  fontSize: titleSize, lineHeight: titleSize * 1.2, letterSpacing: -titleSize * 0.065,
                  width: "60%", marginLeft: split ? 6 : 9, marginBottom: dense ? 14 : large ? 34 : 22
                }}
              >무엇을{"\n"}도와드릴까요?</Text>
              <Cloud style={[styles.cloud, large && styles.cloudWide, dense && styles.denseCloud]} />
            </View>
            <HomeSearch large={large} compact={width < 350 || (split && width < 820)} inline={height < 580} />
          </View>
          {aiBySearch ? ai : split && (
            <Pressable accessibilityRole="button" onPress={() => setHelp(true)} style={[styles.help, dense && styles.denseHelp]}>
              <Icon name="help-circle-outline" size={18} color="signalInk" />
              <Text color="signalInk" variant="label">모델명 확인 방법</Text>
            </Pressable>
          )}
        </View>
      </View>
      <View style={[
        styles.catalog, { paddingRight: insets.right, paddingLeft: split ? 0 : insets.left },
        split && styles.sideCatalog, large && styles.largeCatalog, dense && styles.denseCatalog
      ]}>
        <View style={[styles.section, split && styles.wideSection, split && width <= 1150 && styles.medium]}>
          <View style={[styles.heading, large && styles.wideHeading, dense && styles.denseHeading]}>
            <Text accessibilityRole="header" variant="title" style={[styles.title, large && styles.wideTitle, width < 350 && styles.smallTitle]}>제품별 설명서</Text>
            <Pressable accessibilityRole="button" style={styles.all} onPress={() => router.push("/search")}>
              <Text variant="label" color="textSecondary">전체 보기</Text>
              <Icon name="chevron-forward" size={16} color="textSecondary" />
            </Pressable>
          </View>
          <ProductGrid large={large} dense={dense} size={tileSize} />
          {!aiBySearch && ai}
        </View>
      </View>
      <Modal transparent visible={help} animationType="fade" onRequestClose={() => setHelp(false)}>
        <View style={styles.modal}>
          <Pressable accessibilityRole="button" accessibilityLabel="도움말 닫기" style={StyleSheet.absoluteFill} onPress={() => setHelp(false)} />
          <ScrollView style={styles.dialog} contentContainerStyle={styles.dialogContent}>
            <Text variant="title" accessibilityRole="header">모델명은 어디에 있나요?</Text>
            <Text>제품 뒷면이나 옆면, 문 안쪽에 붙은 라벨에서 ‘모델명’ 또는 ‘Model’을 찾아보세요.</Text>
            <Text color="textSecondary">휴대폰은 설정의 기기 정보에서 확인할 수 있어요.</Text>
            <Button label="확인" onPress={() => setHelp(false)} />
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ProductGrid({ large, dense, size }: { large: boolean; dense: boolean; size: number }) {
  const styles = useStyles();
  const router = useRouter();
  const { colorScheme } = useTheme();
  return (
    <View style={[styles.grid, large && styles.wideGrid, dense && styles.denseGrid]}>
      {products.map(({ image, label }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => router.push({ pathname: "/search", params: { product: label } })}
          style={(state) => [styles.tile, "hovered" in state && state.hovered === true && styles.hover, state.pressed && styles.pressed]}
        >
          <Image accessible={false} source={image} resizeMode="contain"
            style={{ width: size, maxWidth: "100%", height: size, borderRadius: colorScheme === "dark" ? size * 0.3 : 0 }} />
          <Text variant="label" style={[styles.name, large && styles.wideName]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  split: { flexDirection: "row" },
  hero: { alignItems: "center", zIndex: 2 },
  yellow: { position: "absolute", backgroundColor: colors.signal },
  topFill: { top: 0, left: 0, right: 0, bottom: 22 },
  sideFill: { top: 0, left: 0, bottom: 0, width: "92.2%" },
  curve: { borderRadius: "50%" },
  bottomCurve: { bottom: 0, height: 46, width: "100%" },
  sideCurve: { right: 0, width: "16%", height: "100%" },
  inner: { width: "91%", maxWidth: 565, paddingTop: 18, paddingBottom: 43 },
  denseInner: { paddingTop: 8, paddingBottom: 32 },
  sideInner: { width: "82%", maxWidth: 585, flexGrow: 1, justifyContent: "center", paddingTop: 64, paddingBottom: 24 },
  medium: { width: "86%" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 9, marginBottom: 25 },
  actions: { flexDirection: "row" },
  denseNav: { marginBottom: 8 },
  sideNav: { position: "absolute", left: 0, right: 0, paddingLeft: 0, marginBottom: 0 },
  welcome: { zIndex: 2 },
  cloud: { position: "absolute", right: 0, bottom: -10, width: "43%" },
  cloudWide: { right: "-1%", bottom: -16, width: "44%", maxWidth: 248 },
  denseCloud: { maxWidth: 156, bottom: -6 },
  denseHelp: { marginTop: 2 },
  help: { flexDirection: "row", alignSelf: "center", gap: 5, alignItems: "center", marginTop: 13, minHeight: 44 },
  catalog: { alignItems: "center", paddingTop: 24, paddingBottom: 18 },
  sideCatalog: { flex: 1, justifyContent: "center" },
  largeCatalog: { paddingVertical: 38 },
  denseCatalog: { paddingTop: 8, paddingBottom: 10 },
  section: { width: "90%", maxWidth: 561 },
  wideSection: { width: "78%", maxWidth: 720 },
  heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginHorizontal: "2%", marginBottom: 10 },
  wideHeading: { marginHorizontal: "5%", marginBottom: 36 },
  denseHeading: { marginBottom: 4 },
  smallTitle: { fontSize: 20 },
  title: { flexShrink: 1, fontSize: 23, letterSpacing: -1.26 },
  wideTitle: { fontSize: 31, lineHeight: 40, letterSpacing: -1.7 },
  all: { flexDirection: "row", gap: 2, minHeight: 44, alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 13 },
  denseGrid: { rowGap: 7 },
  wideGrid: { rowGap: 28 },
  tile: { alignItems: "center", width: "33.3333%" },
  hover: { transform: [{ translateY: -4 }] },
  pressed: { opacity: 0.76, transform: [{ scale: 0.97 }] },
  name: { fontSize: 15, lineHeight: 20, letterSpacing: -0.6 },
  wideName: { fontSize: 19, lineHeight: 25, letterSpacing: -0.8, marginTop: 3 },
  ai: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 10, marginTop: 22, minHeight: 48 },
  denseAi: { marginTop: 6, minHeight: 44 },
  wideAi: { marginTop: 46 },
  modal: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#19171366", padding: spacing.lg },
  dialog: { width: "100%", maxWidth: 400, flexGrow: 0, backgroundColor: colors.background, borderRadius: radii.xl },
  dialogContent: { padding: spacing.xl, gap: spacing.md }
}));
