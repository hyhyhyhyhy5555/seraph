import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Button, Icon, Text, TextField } from "@/components/ui";
import { getCategories, searchDbManuals, type Category, type ManualSummary } from "@/lib/api";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, sizes, spacing } from "@/theme/tokens";

type DeviceIntakeProps = {
  onIssueSelect: (issue: string) => void;
  onManualSelect: (manual?: ManualSummary) => void;
  selectedManual?: ManualSummary;
};

const issues = ["오류가 떠요", "사용 방법", "청소·관리", "부품·필터 교체"];
const pageSize = 6;

type ProductFilter = { category?: Category; query: string; offset: number };
type ProductLookup = { filter: ProductFilter; manuals: ManualSummary[] | null };

function hasManuals(category: Category): boolean {
  return category.manualCount > 0 || category.children.some(hasManuals);
}

export function DeviceIntake({ onIssueSelect, onManualSelect, selectedManual }: DeviceIntakeProps) {
  const styles = useStyles();
  const [categories, setCategories] = useState<Category[] | null>();
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [filter, setFilter] = useState<ProductFilter>({ query: "", offset: 0 });
  const [lookup, setLookup] = useState<ProductLookup>();
  const { isCompact } = useResponsiveLayout();
  const hasSelectedManual = Boolean(selectedManual);

  useEffect(() => {
    if (hasSelectedManual) return;
    const controller = new AbortController();
    setCategories(undefined);
    void getCategories(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        const visibleCategories = items.flatMap((item) => item.manualCount > 0 ? [item, ...item.children] : item.children);
        setCategories(visibleCategories.filter(hasManuals));
      })
      .catch(() => { if (!controller.signal.aborted) setCategories(null); });
    return () => controller.abort();
  }, [categoryAttempt, hasSelectedManual]);

  useEffect(() => {
    const q = filter.query.trim();
    if (hasSelectedManual || (!filter.category && !q)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchDbManuals({
        q: q || undefined,
        categoryId: filter.category?.id,
        offset: filter.offset,
        limit: pageSize + 1,
        aiReady: true
      }, controller.signal)
        .then((manuals) => { if (!controller.signal.aborted) setLookup({ filter, manuals }); })
        .catch(() => { if (!controller.signal.aborted) setLookup({ filter, manuals: null }); });
    }, q ? 200 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filter, hasSelectedManual]);

  const manuals = lookup?.filter === filter ? lookup.manuals : undefined;
  const hasNextPage = (manuals?.length ?? 0) > pageSize;

  const issueChoices = (
    <View style={styles.section}>
      <Text variant="label" color="textSecondary">어떤 도움이 필요하세요?</Text>
      <View style={styles.choiceGrid}>
        {issues.map((issue) => <ChoiceChip key={issue} label={issue} onPress={() => onIssueSelect(issue)} />)}
      </View>
    </View>
  );

  if (hasSelectedManual) {
    return <View style={styles.panel}>{issueChoices}</View>;
  }

  return (
    <View style={styles.panel}>
      <View style={styles.headingCopy}>
        <Text variant="heading">어느 기기에서 막히셨나요?</Text>
        <Text color="textSecondary">제품을 고르면 해당 설명서에서 답을 찾아요.</Text>
      </View>

      {categories === undefined ? (
        <Text accessibilityLiveRegion="polite" color="textTertiary">기기 목록을 불러오는 중…</Text>
      ) : null}
      {categories === null ? (
        <View style={styles.section}>
          <Text accessibilityLiveRegion="polite" color="textSecondary">기기 분류를 불러오지 못했어요.</Text>
          <Button label="기기 분류 다시 불러오기" size="sm" variant="link" style={styles.inlineAction} onPress={() => setCategoryAttempt((attempt) => attempt + 1)} />
        </View>
      ) : null}
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {categories?.map((category) => (
          <ChoiceChip
            key={category.id}
            label={category.name}
            selected={filter.category?.id === category.id}
            onPress={() => setFilter((current) => ({ ...current, category, offset: 0 }))}
          />
        ))}
        <ChoiceChip label="잘 모르겠어요" onPress={() => setFilter({ query: "", offset: 0 })} />
      </ScrollView>

      <TextField
        accessibilityLabel="채팅에서 모델명 또는 제조사 검색"
        autoCapitalize="none"
        autoCorrect={false}
        leadingIcon="search-outline"
        maxLength={160}
        onChangeText={(query) => setFilter((current) => ({ ...current, query, offset: 0 }))}
        onSubmitEditing={Keyboard.dismiss}
        placeholder="모델명 또는 제조사 검색"
        returnKeyType="search"
        value={filter.query}
      />

      {filter.category || filter.query.trim() ? (
        <View style={styles.section}>
          <Text variant="label" color="textSecondary">{filter.category ? `${filter.category.name}에서 질문할 제품` : "질문할 제품"}</Text>
          {manuals === undefined ? (
            <Text accessibilityLiveRegion="polite" color="textTertiary">제품을 찾는 중…</Text>
          ) : null}
          {manuals === null ? (
            <>
              <Text accessibilityLiveRegion="polite" color="textSecondary">제품 목록을 불러오지 못했어요.</Text>
              <Button label="제품 목록 다시 불러오기" size="sm" variant="link" style={styles.inlineAction} onPress={() => setFilter((current) => ({ ...current }))} />
            </>
          ) : null}
          {manuals?.length === 0 ? (
            <Text accessibilityLiveRegion="polite" color="textSecondary">질문할 수 있는 제품을 찾지 못했어요. 모델명이나 분류를 바꿔 보세요.</Text>
          ) : null}
          <View style={[styles.choiceGrid, isCompact && styles.choiceGridCompact]}>
            {manuals?.slice(0, pageSize).map((manual) => (
              <ChoiceChip
                key={manual.id}
                label={manual.matchedModelName || manual.modelName || manual.title}
                detail={[manual.manufacturer?.name, manual.modelName && manual.title !== manual.modelName ? manual.title : null].filter(Boolean).join(" · ")}
                onPress={() => onManualSelect(manual)}
              />
            ))}
          </View>
          {filter.offset > 0 || hasNextPage ? (
            <View style={styles.pageActions}>
              <Button label="이전 제품" size="sm" variant="secondary" disabled={filter.offset === 0} onPress={() => setFilter({ ...filter, offset: filter.offset - pageSize })} />
              <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">{filter.offset / pageSize + 1}페이지</Text>
              <Button label="다음 제품" size="sm" variant="secondary" disabled={!hasNextPage} onPress={() => setFilter({ ...filter, offset: filter.offset + pageSize })} />
            </View>
          ) : null}
        </View>
      ) : null}

      {filter.category ? issueChoices : null}

      <View style={styles.skipRow}>
        <Icon name="chatbubble-ellipses-outline" size="sm" color="textTertiary" />
        <Text variant="caption" color="textTertiary">기기를 모르겠다면 아래에 증상부터 바로 적어도 괜찮아요.</Text>
      </View>
    </View>
  );
}

function ChoiceChip({ label, detail, selected, onPress }: { label: string; detail?: string; selected?: boolean; onPress: () => void }) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-pressed={Platform.OS === "web" ? selected : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, detail && styles.productChip, selected && styles.chipSelected, pressed && styles.chipPressed]}
    >
      <Text variant="label" color={selected ? "onPrimary" : "text"}>{label}</Text>
      {detail ? <Text variant="caption" color="textSecondary">{detail}</Text> : null}
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg, borderWidth: 1, gap: spacing.md, marginBottom: spacing.md, padding: spacing.md },
  headingCopy: { gap: spacing.xxs },
  chipRow: { gap: spacing.xs, paddingRight: spacing.sm },
  chip: { alignItems: "center", backgroundColor: colors.background, borderColor: colors.borderStrong, borderRadius: radii.pill, borderWidth: 1, justifyContent: "center", maxWidth: "100%", minHeight: sizes.touchTarget, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  productChip: { alignItems: "flex-start", borderRadius: radii.md },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipPressed: { opacity: 0.72 },
  section: { gap: spacing.xs },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  choiceGridCompact: { flexDirection: "column" },
  inlineAction: { alignSelf: "flex-start" },
  pageActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  skipRow: { alignItems: "center", flexDirection: "row", gap: spacing.xs }
}));
