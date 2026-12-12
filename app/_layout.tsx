import { Stack, usePathname, useRootNavigationState, useRouter } from "expo-router";
import { useFonts } from "expo-font";
import { useEffect, useState } from "react";
import { StatusBar, StyleSheet, View } from "react-native";

import { ThemeProvider, useTheme, useThemeColors } from "@/theme/ThemeProvider";
import { shouldShowLanding } from "@/lib/launchPreferences";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Pretendard: require("../assets/fonts/Pretendard-Regular.otf"),
    PretendardMedium: require("../assets/fonts/Pretendard-Medium.otf"),
    PretendardSemiBold: require("../assets/fonts/Pretendard-SemiBold.otf"),
    PretendardBold: require("../assets/fonts/Pretendard-Bold.otf")
  });

  if (!fontsLoaded) {
    return null;
  }

  return <ThemeProvider><AppNavigator /></ThemeProvider>;
}

function AppNavigator() {
  const router = useRouter();
  const pathname = usePathname();
  const navigationState = useRootNavigationState();
  const { colorScheme } = useTheme();
  const colors = useThemeColors();
  const [launchChecked, setLaunchChecked] = useState(false);
  const isHome = pathname === "/";

  useEffect(() => {
    if (!navigationState?.key || launchChecked) return;
    if (!isHome) {
      setLaunchChecked(true);
      return;
    }

    let active = true;
    void shouldShowLanding()
      .catch(() => false)
      .then((showLanding) => {
        if (!active) return;
        if (showLanding) router.replace("/landing");
        setLaunchChecked(true);
      });

    return () => { active = false; };
  }, [isHome, launchChecked, navigationState?.key, router]);

  return (
    <>
      <StatusBar barStyle={!isHome && pathname !== "/landing" && colorScheme === "dark" ? "light-content" : "dark-content"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colors.background
          }
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="manual" />
        <Stack.Screen name="landing" options={{ animation: "fade" }} />
      </Stack>
      {isHome && !launchChecked ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} /> : null}
    </>
  );
}
