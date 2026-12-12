import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { createThemedStyles } from "@/theme/ThemeProvider";

import { Text } from "./Text";

export function Brand({ onYellow = false, large = false }: { onYellow?: boolean; large?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <View style={[styles.mark, large && styles.largeMark]}>
        <View style={styles.dot} />
      </View>
      <Text variant="title" color={onYellow ? "signalInk" : "text"} style={large ? styles.large : styles.name}>
        세라프
      </Text>
    </View>
  );
}

export function Cloud({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ aspectRatio: 1.5 }, style]}>
      <Image
        accessible={false}
        resizeMode="contain"
        source={require("../../../assets/guide/cloud.png")}
        style={{ width: "100%", height: "100%" }}
      />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 7 },
  mark: {
    alignItems: "center", justifyContent: "center", width: 24, height: 24,
    borderRadius: 7, backgroundColor: colors.signalInk, borderWidth: 1, borderColor: colors.signalInk
  },
  largeMark: { width: 28, height: 28, borderRadius: 8 },
  dot: { width: "36%", aspectRatio: 1, borderRadius: 9, backgroundColor: colors.signal },
  name: { fontSize: 22, lineHeight: 28, letterSpacing: -1.2 },
  large: { fontSize: 26, lineHeight: 32, letterSpacing: -1.4 }
}));
