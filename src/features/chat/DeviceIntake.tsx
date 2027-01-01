import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";

import { Button, Cloud, Icon, Text, TextField, type IconName } from "@/components/ui";
import { getCategories, searchDbManuals, type Category, type ManualSummary } from "@/lib/api";
import type { RecentManual } from "@/lib/recentManuals";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, sizes, spacing } from "@/theme/tokens";

type DeviceIntakeProps = {
  filter: ProductFilter;
  setFilter: Dispatch<SetStateAction<ProductFilter>>;
  onIssueSelect: (issue: string) => void;
  onManualSelect: (manual?: ManualSummary) => void;
  onRequestManual?: (query: string, category?: string) => void;
  selectedManual?: ManualSummary;
  questionTopics?: readonly string[];
  onTopicSelect?: (topic: string) => void;
  short: boolean;
  recentManuals?: readonly RecentManual[];
  recentManualError?: string;
  onRecentManualSelect?: (manual: RecentManual) => void;
  onClearRecentManuals?: () => void;
  onOpenSavedManuals?: () => void;
};

const issues = [
  { label: "오류가 떠요", icon: "alert-circle-outline" },
  { label: "사용 방법", icon: "book-outline" },
  { label: "청소·관리", icon: "water-outline" },
  { label: "부품·필터 교체", icon: "construct-outline" }
] as const;
const pageSize = 6;

export type ProductFilter = { category?: Category; query: string; offset: number };
type ProductLookup = { filter: ProductFilter; manuals: ManualSummary[] | null };

function subtreeReadyCount(category: Category, field: "aiReadyCount" | "selectionOnlyCount" = "aiReadyCount"): number | undefined {
  let count = category[field];
  if (count === undefined) return undefined;
  for (const child of category.children) {
    const childCount = subtreeReadyCount(child, field);
    if (childCount === undefined) return undefined;
    count += childCount;
  }
  return count;
}

function selectableCategories(category: Category): Category[] {
  const direct = category.manualCount > 0 || category.children.length === 0 ? [category] : [];
  return [...direct, ...category.children.flatMap(selectableCategories)];
}

function categoryPriority(category: Category) {
  if ((subtreeReadyCount(category) ?? 0) > 0) return 2;
  return category.manualCount > 0 ? 1 : 0;
}

export function DeviceIntake({ filter, setFilter, onIssueSelect, onManualSelect, onRequestManual, selectedManual, questionTopics, onTopicSelect, short, recentManuals, recentManualError, onRecentManualSelect, onClearRecentManuals, onOpenSavedManuals }: DeviceIntakeProps) {
  const styles = useStyles();
  const [categories, setCategories] = useState<Category[] | null>();
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [lookup, setLookup] = useState<ProductLookup>();
  const { width, isCompact } = useResponsiveLayout();
  const narrow = width < 350;
  const twoColumns = width >= 640;
  const hasSelectedManual = Boolean(selectedManual);

  useEffect(() => {
    if (hasSelectedManual) return;
    const controller = new AbortController();
    setCategories(undefined);
    void getCategories(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setCategories(items.flatMap(selectableCategories).sort((a, b) => categoryPriority(b) - categoryPriority(a)));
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
  const category = filter.category;
  const selectionCount = category && subtreeReadyCount(category, "selectionOnlyCount");
  const needsSelection = Boolean(category && !filter.query.trim() && manuals?.length &&
    manuals.every((manual) => manual.requiresExplicitSelection) &&
    (selectionCount === undefined ? filter.offset === 0 && !hasNextPage : selectionCount === subtreeReadyCount(category)));
  const visibleCount = isCompact ? 6 : 10;
  const visibleCategories = categories?.filter((item, index) => expanded || index < visibleCount || item.id === filter.category?.id);

  const issueChoices = (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">질문 주제</Text>
      <View style={[styles.choiceGrid, hasSelectedManual && !twoColumns && styles.choiceGridCompact]}>
        {selectedManual && questionTopics?.length && onTopicSelect ? questionTopics.map((topic) => (
          <ChoiceChip key={topic} label={topic} icon="book-outline" twoColumns={twoColumns} onPress={() => onTopicSelect(topic)} />
        )) : issues.map(({ label, icon }) => (
          <ChoiceChip key={label} label={label} icon={icon} onPress={() => onIssueSelect(label)} />
        ))}
      </View>
    </View>
  );

  if (hasSelectedManual) return issueChoices;

  return (
    <View style={styles.panel}>
      <View style={[styles.greeting, (isCompact || short) && styles.greetingCompact, short && styles.greetingShort]}>
        <View style={styles.welcome}>
          <Text variant="display" color="signalInk" style={[styles.headline, isCompact && styles.headlineCompact, (narrow || short) && styles.headlineSmall]}>
            {"어떤 제품을\n사용하시나요?"}
          </Text>
          <Cloud style={[styles.cloud, narrow && styles.cloudNarrow, short && styles.cloudShort]} />
        </View>
        <TextField
          accessibilityLabel="채팅에서 모델명 또는 제조사 검색"
          autoCapitalize="none"
          autoCorrect={false}
          leadingIcon="search-outline"
          maxLength={160}
          onChangeText={(query) => setFilter((current) => ({ ...current, query, offset: 0 }))}
          onSubmitEditing={Keyboard.dismiss}
          placeholder={narrow ? "모델명 또는 제조사" : "모델명 또는 제조사 검색"}
          returnKeyType="search"
          value={filter.query}
        />
      </View>
      {!filter.category && !filter.query.trim() && onOpenSavedManuals ? (
        <Button label="저장한 설명서" leadingIcon="bookmark-outline" variant="secondary" onPress={onOpenSavedManuals} />
      ) : null}
      {!filter.category && !filter.query.trim() && Boolean(recentManuals?.length) && onRecentManualSelect ? (
        <View style={styles.section}>
          <View style={styles.categoryHeading}>
            <Text variant="heading" accessibilityRole="header">최근 질문한 설명서</Text>
            {onClearRecentManuals ? (
              <Button label="기록 지우기" accessibilityLabel="최근 질문한 설명서 기록 지우기" size="sm" variant="link" onPress={onClearRecentManuals} />
            ) : null}
          </View>
          <View style={[styles.choiceGrid, !twoColumns && styles.choiceGridCompact]}>
            {recentManuals?.map((manual) => (
              <ChoiceChip
                key={JSON.stringify([manual.manualId, manual.revisionId, manual.modelAlias])}
                label={manual.label}
                icon="book-outline"
                detail=""
                twoColumns={twoColumns}
                onPress={() => onRecentManualSelect(manual)}
              />
            ))}
          </View>
          {recentManualError ? <Text accessibilityLiveRegion="polite" color="textSecondary">{recentManualError}</Text> : null}
        </View>
      ) : null}
      <View style={styles.section}>
        <View style={styles.categoryHeading}>
          <Text variant="heading">제품 종류</Text>
          {(categories?.length ?? 0) > visibleCount ? (
            <Button
              label={expanded ? "접기" : "전체 보기"}
              aria-expanded={expanded}
              trailingIcon={expanded ? "chevron-up" : "chevron-down"}
              size="sm"
              variant="link"
              onPress={() => setExpanded(!expanded)}
            />
          ) : null}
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
        <View style={styles.choiceGrid}>
          {visibleCategories?.map((category) => (
            <ChoiceChip
              key={category.id}
              label={category.name}
              readyCount={subtreeReadyCount(category)}
              selected={filter.category?.id === category.id}
              onPress={() => {
                setExpanded(false);
                setFilter((current) => ({ ...current, category, offset: 0 }));
              }}
            />
          ))}
          <ChoiceChip label="잘 모르겠어요" onPress={() => setFilter((current) => current.category ? { query: current.query, offset: 0 } : current)} />
        </View>
      </View>

      {filter.category || filter.query.trim() ? (
        <View style={styles.section}>
          <Text variant="heading">{filter.category ? `${filter.category.name} 제품 선택` : "제품 선택"}</Text>
          {needsSelection ? (
            <Text accessibilityLiveRegion="polite" color="textSecondary">이 분류는 제품을 선택한 뒤 질문해 주세요.</Text>
          ) : null}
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
          <View style={[styles.choiceGrid, !twoColumns && styles.choiceGridCompact]}>
            {manuals?.slice(0, pageSize).map((manual) => (
              <ChoiceChip
                key={manual.id}
                twoColumns={twoColumns}
                label={manual.matchedModelName || manual.modelName || manual.title}
                detail={[
                  manual.requiresExplicitSelection && "선택 후 질문",
                  manual.manufacturer?.name,
                  manual.modelName && manual.title !== manual.modelName ? manual.title : null
                ].filter(Boolean).join(" · ")}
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
          {manuals && (filter.query.trim() || manuals.length === 0 || needsSelection) && onRequestManual ? (
            <View style={styles.section}>
              {manuals.length > 0 ? <Text color="textSecondary" variant="caption">찾는 제품이 없나요?</Text> : null}
              <Button label="설명서 요청하기" leadingIcon="add-outline" size="sm" variant="secondary"
                onPress={() => onRequestManual(filter.query.trim(), filter.category?.name)} />
            </View>
          ) : null}
        </View>
      ) : null}

      {filter.category && !needsSelection ? issueChoices : null}

      {!needsSelection ? (
        <View style={styles.skipRow}>
          <Icon name="sparkles" size="sm" color="ai" />
          <Text color="textSecondary" style={styles.hint}>제품을 몰라도 아래에 바로 질문할 수 있어요.</Text>
        </View>
      ) : null}
    </View>
  );
}

function ChoiceChip({ label, detail, readyCount, icon, selected, twoColumns, onPress }: { label: string; detail?: string; readyCount?: number; icon?: IconName; selected?: boolean; twoColumns?: boolean; onPress: () => void }) {
  const styles = useStyles();
  const readyDescription = readyCount === undefined ? undefined : `질문 가능 ${readyCount}개`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={readyDescription ? `${label}, ${readyDescription}` : undefined}
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-pressed={Platform.OS === "web" ? selected : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, detail !== undefined && styles.productChip, twoColumns && styles.half, selected && styles.chipSelected, pressed && styles.chipPressed]}
    >
      {icon ? <Icon name={icon} color="primary" /> : null}
      <View style={styles.chipCopy}>
        <Text variant="label" color={selected ? "signalInk" : "text"}>{label}</Text>
        {detail ? <Text variant="caption" color="textSecondary">{detail}</Text> : null}
        {readyDescription ? <Text variant="caption" color={selected ? "signalInk" : "textSecondary"}>{readyDescription}</Text> : null}
      </View>
      {detail !== undefined ? <Icon name="chevron-forward" size="sm" color="textTertiary" /> : null}
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  panel: { gap: spacing.lg },
  greeting: { backgroundColor: colors.signal, borderRadius: 32, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, paddingTop: spacing.md },
  greetingCompact: { borderRadius: 26, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  greetingShort: { paddingVertical: spacing.xs },
  welcome: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headline: { flex: 1, letterSpacing: -1.7, paddingVertical: spacing.md, paddingLeft: spacing.xs },
  headlineCompact: { fontSize: 25, lineHeight: 31, letterSpacing: -1.2, paddingLeft: spacing.xxs },
  headlineSmall: { fontSize: 21, lineHeight: 26, letterSpacing: -1, paddingVertical: spacing.xs },
  cloud: { width: "42%", maxWidth: 204, alignSelf: "flex-end" },
  cloudNarrow: { width: "34%" },
  cloudShort: { maxWidth: 100 },
  categoryHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" },
  chip: { flexDirection: "row", gap: spacing.xs, alignItems: "center", backgroundColor: colors.surface, borderRadius: radii.pill, justifyContent: "center", maxWidth: "100%", minHeight: sizes.touchTarget, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  chipCopy: { flexShrink: 1, minWidth: 0, gap: spacing.xxs },
  half: { flexBasis: "49%", flexGrow: 1 },
  productChip: { justifyContent: "space-between", borderRadius: radii.lg, backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderWidth: 1, paddingVertical: spacing.sm },
  chipSelected: { backgroundColor: colors.signal },
  chipPressed: { opacity: 0.72 },
  section: { gap: spacing.sm },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  choiceGridCompact: { flexDirection: "column" },
  inlineAction: { alignSelf: "flex-start" },
  pageActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  skipRow: { alignItems: "center", flexDirection: "row", gap: spacing.xs },
  hint: { flexShrink: 1 }
}));
