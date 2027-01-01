import { Tabs, usePathname } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Brand, Icon, IconButton, type IconName } from "@/components/ui";
import { createThemedStyles, useThemeColors } from "@/theme/ThemeProvider";
import { radii, sizes } from "@/theme/tokens";
import { useResponsiveLayout } from "@/theme/responsive";

export const unstable_settings = { initialRouteName: "index" };

type TabIconProps = {
  focused: boolean;
  focusedName: IconName;
  name: IconName;
};

function TabIcon({ focused, focusedName, name }: TabIconProps) {
  const styles = useStyles();
  return (
    <View style={[styles.iconFrame, focused && styles.iconFrameFocused]}>
      <Icon
        name={focused ? focusedName : name}
        size={21}
        color={focused ? "signalInk" : "textTertiary"}
      />
    </View>
  );
}

export default function TabsLayout() {
  const colors = useThemeColors();
  const styles = useStyles();
  const { tier, width, height } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const isHome = usePathname() === "/";
  const availableHeight = height - insets.top - insets.bottom;
  const tabWidth = (width - 2 * Math.max(insets.left, insets.right)) / 4;
  const isWideWeb = Platform.OS === "web" && tier === "desktop" && availableHeight >= 300;
  const beside = isWideWeb || tabWidth >= 192 || (tabWidth >= 124 && availableHeight < 500);
  const [isRailCollapsed, setIsRailCollapsed] = useState(false);
  const barStyle = isWideWeb
    ? [styles.tabBarWide, isRailCollapsed && styles.tabBarCollapsed, {
        paddingTop: insets.top + (availableHeight < 360 ? 64 : 92),
        paddingBottom: insets.bottom + 8
      }]
    : {
        height: (beside ? 54 : 74) + insets.bottom,
        paddingBottom: insets.bottom + (beside ? 4 : 8),
        paddingTop: beside ? 4 : 6
      };

  return (
    <View style={styles.shell}>
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{
        headerShown: false,
        tabBarPosition: isWideWeb ? "left" : "bottom",
        tabBarActiveTintColor: colors.primary,
        tabBarActiveBackgroundColor: isWideWeb && !isRailCollapsed ? colors.primarySoft : "transparent",
        tabBarInactiveBackgroundColor: "transparent",
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarHideOnKeyboard: true,
        tabBarShowLabel: !isWideWeb || !isRailCollapsed,
        tabBarLabelPosition: beside ? "beside-icon" : "below-icon",
        tabBarLabelStyle: [styles.label, beside && styles.inlineLabel, isWideWeb && styles.railLabel],
        tabBarStyle: isHome ? { display: "none" } : [styles.tabBar, barStyle],
        tabBarItemStyle: isWideWeb
          ? [styles.tabItemWide, isRailCollapsed && styles.tabItemCollapsed]
          : beside ? undefined : styles.tabItem
      }}
      >
      <Tabs.Screen
        name="chat"
        options={{
          title: "AI 검색",
          tabBarAccessibilityLabel: "AI 검색 탭",
          tabBarIcon: ({ focused }) => (
            <TabIcon
              focused={focused}
              name="chatbubble-ellipses-outline"
              focusedName="chatbubble-ellipses"
            />
          )
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: "홈",
          tabBarAccessibilityLabel: "설명서 검색 탭",
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="home-outline" focusedName="home" />
          )
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: "메뉴",
          tabBarAccessibilityLabel: "서비스 메뉴 탭",
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="grid-outline" focusedName="grid" />
          )
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "설정",
          tabBarAccessibilityLabel: "설정 탭",
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="settings-outline" focusedName="settings" />
          )
        }}
      />
      </Tabs>
      {isWideWeb && !isHome ? (
        <View style={[styles.railToggle, isRailCollapsed && styles.railToggleCollapsed,
          { top: insets.top + (availableHeight < 360 ? 8 : 24) }]}>
          {!isRailCollapsed && <Brand />}
          <IconButton
            accessibilityLabel={isRailCollapsed ? "메뉴 펼치기" : "메뉴 접기"}
            icon={isRailCollapsed ? "menu" : "chevron-back"}
            onPress={() => setIsRailCollapsed((current) => !current)}
            variant="plain"
          />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  tabBar: {
    backgroundColor: colors.background,
    borderTopColor: colors.border
  },
  tabItem: {
    paddingVertical: 3
  },
  tabBarWide: {
    borderRightColor: colors.border,
    borderRightWidth: 1,
    borderTopWidth: 0,
    height: "100%",
    minWidth: 0,
    paddingHorizontal: 8,
    width: sizes.navigationRail
  },
  tabBarCollapsed: { width: 84 },
  tabItemWide: {
    borderRadius: radii.md,
    flex: 1,
    maxHeight: 56,
    paddingHorizontal: 10
  },
  tabItemCollapsed: { paddingHorizontal: 6 },
  label: {
    fontFamily: "PretendardSemiBold",
    fontSize: 12,
    marginTop: 3
  },
  inlineLabel: { marginTop: 0, marginLeft: 10, marginRight: 0 },
  railLabel: { fontSize: 15 },
  iconFrame: {
    alignItems: "center",
    borderRadius: radii.pill,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  iconFrameFocused: {
    backgroundColor: colors.signal
  },
  railToggle: {
    alignItems: "center", flexDirection: "row", justifyContent: "space-between", width: sizes.navigationRail - 32,
    left: 22, position: "absolute", zIndex: 20
  },
  railToggleCollapsed: { left: 20, width: 44 }
}));
