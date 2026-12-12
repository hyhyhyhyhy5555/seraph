import { useSyncExternalStore } from "react";
import { Platform, useWindowDimensions } from "react-native";

export type LayoutTier = "compact" | "foldable" | "tablet" | "desktop";

const subscribeToHydration = () => () => undefined;
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// Static Expo HTML knows neither browser-only fonts nor URL query parameters.
export const useHydrated = Platform.OS === "web"
  ? function useWebHydration() {
      return useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
    }
  : () => true;

export function getLayoutTier(width: number): LayoutTier {
  if (width < 480) return "compact";
  if (width < 720) return "foldable";
  if (width < 1024) return "tablet";
  return "desktop";
}

// Home and welcome use the space inside the device's safe area.
export function getGuideLayout(width: number, height: number) {
  const split = width > 900 || (width >= 568 && width >= height);
  const dense = height < (split ? 660 : 800);
  const large = split && !dense && width > 900;
  const titleSize = split
    ? Math.max(22, Math.min(width * (width <= 1150 ? 0.0355 : 0.038), dense ? 38 : 58))
    : Math.max(24, Math.min(48, width * 0.09));
  // Reserve room for the header, labels and actions before sizing the three rows.
  const headerHeight = split ? 0 : (dense ? 162 : 208) + titleSize * 2.4;
  const catalogSpace = dense ? 194 : large ? 390 : 252;
  const rowSpace = (height - headerHeight - catalogSpace) / 3;
  const tileSize = Math.min(split ? width * 0.14 : width * 0.26, large ? 158 : 134, Math.max(56, rowSpace));
  return { split, dense, large, titleSize, tileSize };
}

export function useResponsiveLayout() {
  const dimensions = useWindowDimensions();
  const useInitialWebSize = !useHydrated();
  const width = useInitialWebSize ? 0 : dimensions.width;
  const height = useInitialWebSize ? 0 : dimensions.height;
  const tier = getLayoutTier(width);

  return {
    width,
    height,
    tier,
    isCompact: tier === "compact",
    isFoldable: tier === "foldable",
    isTablet: tier === "tablet",
    isDesktop: tier === "desktop",
    horizontalPadding: width < 350 ? 12 : tier === "compact" ? 16 : tier === "foldable" ? 20 : tier === "tablet" ? 24 : 32,
    fontScale: tier === "compact" ? 0.88 : tier === "foldable" ? 0.93 : tier === "tablet" ? 0.97 : 1
  };
}
