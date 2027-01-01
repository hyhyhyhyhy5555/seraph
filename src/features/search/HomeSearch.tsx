import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

import { Icon, IconButton, Text } from "@/components/ui";
import { searchDbManuals, type ManualSummary } from "@/lib/api";
import { createThemedStyles, useThemeColors } from "@/theme/ThemeProvider";
import { radii, spacing } from "@/theme/tokens";

type HomeSearchProps = { large: boolean; compact: boolean; inline: boolean };

export function HomeSearch({ large, compact, inline }: HomeSearchProps) {
  const router = useRouter();
  const styles = useStyles();
  const colors = useThemeColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [matches, setMatches] = useState<ManualSummary[]>([]);
  const [active, setActive] = useState(-1);
  const term = query.trim();

  useEffect(() => {
    setMatches([]);
    setActive(-1);
    if (!focused || !term) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchDbManuals({ q: term, limit: 3 }, controller.signal)
        .then(rows => { if (!controller.signal.aborted) setMatches(rows); })
        .catch(() => { /* Full search provides a retry if the service is offline. */ });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, focused]);

  function openManual(manual: ManualSummary) {
    setFocused(false);
    input.current?.blur();
    router.push({ pathname: "/manual", params: { id: manual.id, modelAlias: manual.matchedModelName ?? undefined } });
  }

  function submit() {
    if (!term) return input.current?.focus();
    setFocused(false);
    input.current?.blur();
    router.push({ pathname: "/search", params: { q: term } });
  }

  return (
    <View onBlur={Platform.OS === "web" ? (event) => {
      const next = "relatedTarget" in event.nativeEvent ? event.nativeEvent.relatedTarget : null;
      if (event.currentTarget instanceof HTMLElement && next instanceof Node && event.currentTarget.contains(next)) return;
      setFocused(false);
    } : undefined}>
      <View style={[styles.field, large && styles.large, focused && styles.focused]}>
        <IconButton accessibilityLabel="검색" icon="search" iconSize={large ? 25 : 22} color="textSecondary" onPress={submit} />
        <TextInput
          ref={input}
          accessibilityLabel="설명서 검색"
          autoCorrect={false}
          placeholder={compact ? "제품명·모델명 검색" : "제품명이나 모델명을 검색하세요"}
          placeholderTextColor={colors.textTertiary}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={Platform.OS === "web" ? undefined : () => setFocused(false)}
          onSubmitEditing={() => matches[active] ? openManual(matches[active]) : submit()}
          onKeyPress={event => {
            const key = event.nativeEvent.key;
            if (key === "Escape") input.current?.blur();
            if (!term || (key !== "ArrowDown" && key !== "ArrowUp")) return;
            event.preventDefault();
            const count = matches.length + 1;
            setActive(current => key === "ArrowDown" ? (current + 1) % count : (current <= 0 ? count - 1 : current - 1));
          }}
          returnKeyType="search"
          style={[styles.input, large && styles.largeInput]}
          value={query}
        />
        {query && <IconButton accessibilityLabel="검색어 지우기" icon="close-circle" color="textTertiary"
          onPress={() => { setQuery(""); input.current?.focus(); }} />}
      </View>
      {focused && term ? (
        <View
          style={[styles.results, Platform.OS === "web" && !inline && styles.dropdown]}
          onPointerDown={Platform.OS === "web" ? event => event.preventDefault() : undefined}
        >
          {matches.map((manual, index) => (
            <Pressable
              key={manual.id}
              accessibilityRole="button"
              accessibilityState={{ selected: index === active }}
              onPress={() => openManual(manual)}
              style={({ pressed }) => [styles.option, (pressed || index === active) && styles.pressed]}
            >
              <Icon name="document-text-outline" color="textTertiary" />
              <Text style={styles.match} numberOfLines={1}>{manual.title}</Text>
              <Text color="textSecondary" variant="caption" style={styles.model} numberOfLines={1}>
                {manual.matchedModelName ?? manual.modelName}
              </Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={submit} style={[styles.option, active === matches.length && styles.pressed]}>
            <Icon name="search" />
            <Text variant="bodyStrong" style={styles.match} numberOfLines={1}>‘{term}’ 전체 결과 보기</Text>
            <Icon name="arrow-forward" size={18} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  field: {
    backgroundColor: colors.background, borderRadius: radii.pill, height: 56, paddingHorizontal: 8,
    alignItems: "center", flexDirection: "row", borderColor: "transparent", borderWidth: 2,
    boxShadow: "0 9px 20px #a26d001c"
  },
  large: { height: 70, paddingHorizontal: 15 },
  focused: { borderColor: colors.signalInk },
  input: {
    flex: 1, minWidth: 0, marginLeft: 2, height: "100%", padding: 0, color: colors.text,
    fontFamily: "PretendardMedium", fontSize: 16, letterSpacing: -0.55, outlineColor: "transparent", outlineWidth: 0
  },
  largeInput: { fontSize: 18, marginLeft: 10 },
  dropdown: { position: "absolute", top: "100%", left: 0, right: 0, zIndex: 4 },
  results: {
    marginTop: 8, padding: spacing.xs,
    backgroundColor: colors.surfaceRaised, borderRadius: radii.lg, boxShadow: "0 8px 30px #19171321",
    borderColor: colors.border, borderWidth: 1
  },
  option: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, minHeight: 50, borderRadius: radii.md },
  pressed: { backgroundColor: colors.primarySoft },
  match: { flex: 1, minWidth: 0 },
  model: { maxWidth: "38%" }
}));
