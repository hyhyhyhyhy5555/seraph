import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";

import { Brand, Button, Chip, IconButton, Screen, Text, TextField, type IconName } from "@/components/ui";
import { CategoryGrid, ManualList, SearchPath } from "@/features/search";
import { findProductCategory } from "@/features/search/products";
import {
  getCategories,
  getManualManufacturerFacets,
  searchDbManuals,
  type Category,
  type ManualManufacturerFacets,
  type ManualSummary
} from "@/lib/api";
import { manualRequestParams } from "@/lib/manualRequests";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useHydrated, useResponsiveLayout } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

const majorCategoryIcons: Record<string, IconName> = {
  appliances: "home-outline",
  "digital-mobile": "phone-portrait-outline",
  "tv-audio": "tv-outline",
  computer: "laptop-outline",
  "garden-agriculture": "leaf-outline"
};
const manualPageSize = 20;

function getSubtreeManualCount(category: Category): number {
  return category.manualCount + category.children.reduce((sum, child) => sum + getSubtreeManualCount(child), 0);
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string | string[]; product?: string | string[] }>();
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const product = typeof params.product === "string" ? params.product.trim() : "";
  return useHydrated() ? <SearchResults key={JSON.stringify([query, product])} initialQuery={query} initialProduct={product} /> : null;
}

function SearchResults({ initialQuery, initialProduct }: { initialQuery: string; initialProduct: string }) {
  const styles = useStyles();
  const { width } = useResponsiveLayout();
  const router = useRouter();
  const [product, setProduct] = useState(initialProduct);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [categories, setCategories] = useState<Category[]>();
  const [categoryFailed, setCategoryFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [facetAttempt, setFacetAttempt] = useState(0);
  const [facetLookup, setFacetLookup] = useState<{ categoryId: string; attempt: number; data: ManualManufacturerFacets | null }>();
  const [selectedMajorId, setSelectedMajorId] = useState<string | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedManufacturerId, setSelectedManufacturerId] = useState<string | null>(null);
  const [showEmptySubcategories, setShowEmptySubcategories] = useState(false);
  const [choosingCategory, setChoosingCategory] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setCategoryFailed(false);
    getCategories(controller.signal).then((tree) => {
      if (!controller.signal.aborted) setCategories(tree);
    }).catch(() => {
      if (!controller.signal.aborted) setCategoryFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!product || !categories) return;
    const match = findProductCategory(categories, product);
    if (match) {
      setSelectedMajorId(match.major.id);
      setSelectedSubId(match.sub.id);
    } else if (!query.trim()) {
      // A shortcut can still find matching titles before it has its own category.
      setQuery(product);
      setDebouncedQuery(product);
    }
    setProduct("");
  }, [product, categories, query]);

  const selectedMajor = useMemo(
    () => categories?.find((category) => category.id === selectedMajorId) ?? null,
    [categories, selectedMajorId]
  );

  const selectedSub = useMemo(
    () => selectedMajor?.children.find((category) => category.id === selectedSubId) ?? null,
    [selectedMajor, selectedSubId]
  );

  const searchQuery = debouncedQuery || undefined;
  const isSearching = Boolean(searchQuery || query.trim());
  const showCategories = !isSearching || choosingCategory;
  const activeCategory = selectedSub ?? selectedMajor;
  const facetCategoryId = selectedSub?.id;

  useEffect(() => {
    if (!facetCategoryId) return;
    const controller = new AbortController();
    void getManualManufacturerFacets(facetCategoryId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setFacetLookup({ categoryId: facetCategoryId, attempt: facetAttempt, data });
    }).catch(() => {
      if (!controller.signal.aborted) setFacetLookup({ categoryId: facetCategoryId, attempt: facetAttempt, data: null });
    });
    return () => controller.abort();
  }, [facetCategoryId, facetAttempt]);

  const sortedSubcategories = useMemo(() => {
    if (!selectedMajor) return [];
    return [...selectedMajor.children].sort((a, b) => {
      const diff = getSubtreeManualCount(b) - getSubtreeManualCount(a);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, "ko");
    });
  }, [selectedMajor]);

  const activeSubcategories = useMemo(
    () => sortedSubcategories.filter((item) => getSubtreeManualCount(item) > 0),
    [sortedSubcategories]
  );

  const displayedSubcategories = showEmptySubcategories || activeSubcategories.length === 0
    ? sortedSubcategories
    : activeSubcategories;

  const facets = facetLookup?.categoryId === facetCategoryId && facetLookup?.attempt === facetAttempt
    ? facetLookup.data : undefined;
  const selectedManufacturer = facets?.manufacturers.find((item) => item.id === selectedManufacturerId);

  function changeQuery(value: string) {
    setQuery(value);
    if (!value.trim()) setDebouncedQuery("");
  }

  function selectMajor(category: Category) {
    setSelectedMajorId(category.id);
    setSelectedSubId(null);
    setSelectedManufacturerId(null);
    setShowEmptySubcategories(false);
  }

  function selectSub(category: Category) {
    if (category.id !== selectedSubId) {
      setSelectedSubId(category.id);
      setSelectedManufacturerId(null);
    }
    setChoosingCategory(false);
  }

  function askAboutManual(manual: ManualSummary) {
    router.push({
      pathname: "/chat",
      params: { manualId: manual.id, modelAlias: manual.matchedModelName ?? undefined }
    });
  }

  return (
    <Screen scroll keyboardShouldPersistTaps="handled">
      <View style={styles.nav}>
        <IconButton
          accessibilityLabel="홈으로 돌아가기"
          icon="arrow-back"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/")}
        />
        <Brand />
        <IconButton accessibilityLabel="AI로 설명서 찾기" icon="sparkles" color="ai" onPress={() => router.push("/chat")} />
      </View>
      <TextField
        accessibilityLabel="설명서 검색"
        leadingIcon="search-outline"
        placeholder={width < 360 ? "제품명 또는 모델명" : "제품명이나 모델명을 검색하세요"}
        autoCorrect={false}
        returnKeyType="search"
        value={query}
        endAdornment={query ? (
          <IconButton accessibilityLabel="검색어 지우기" icon="close-circle" onPress={() => changeQuery("")} />
        ) : undefined}
        onChangeText={changeQuery}
        onSubmitEditing={() => setDebouncedQuery(query.trim())}
      />
      {categoryFailed ? (
        <View style={styles.error}>
          <Text accessibilityRole="alert" color="textSecondary">제품 목록을 불러오지 못했어요.</Text>
          <Button label="다시 시도" onPress={() => setAttempt(current => current + 1)} />
        </View>
      ) : null}
      {product && !categoryFailed ? (
        <Text style={styles.loading} color="textSecondary" accessibilityLiveRegion="polite">설명서를 찾고 있어요…</Text>
      ) : (
        <>
          <View style={styles.scopeBar}>
            <SearchPath
              selectedMajor={selectedMajor}
              selectedSub={selectedSub}
              selectedManufacturerName={selectedManufacturer?.name ?? null}
              onReset={() => {
                setSelectedMajorId(null);
                setSelectedSubId(null);
                setSelectedManufacturerId(null);
              }}
              onMajor={() => {
                setSelectedSubId(null);
                setSelectedManufacturerId(null);
              }}
              onSub={() => setSelectedManufacturerId(null)}
            />
            {isSearching ? (
              <Button
                label={choosingCategory ? "제품 분류 닫기" : "제품 분류"}
                variant="ghost"
                size="sm"
                aria-expanded={choosingCategory}
                trailingIcon={choosingCategory ? "chevron-up" : "chevron-down"}
                onPress={() => setChoosingCategory((current) => !current)}
              />
            ) : null}
          </View>

          {showCategories && !selectedMajor ? (
            <CategoryGrid
              title="전체 제품"
              items={categories ?? []}
              getIcon={(item) => majorCategoryIcons[item.slugPath] ?? "grid-outline"}
              getMeta={(item) => {
                const count = getSubtreeManualCount(item);
                return count > 0
                  ? `${count.toLocaleString()}개 설명서 · ${item.children.length}개 제품군`
                  : `${item.children.length}개 제품군 · 준비 중`;
              }}
              onPress={selectMajor}
            />
          ) : null}

          {showCategories && selectedMajor && (!selectedSub || isSearching) ? (
            <>
              {sortedSubcategories.length > activeSubcategories.length && activeSubcategories.length > 0 ? (
                <View style={styles.filterBar}>
                  <Chip
                    label={`설명서 있음 ${activeSubcategories.length}`}
                    active={!showEmptySubcategories}
                    onPress={() => setShowEmptySubcategories(false)}
                  />
                  <Chip
                    label={`전체 제품군 ${sortedSubcategories.length}`}
                    active={showEmptySubcategories}
                    onPress={() => setShowEmptySubcategories(true)}
                  />
                </View>
              ) : null}
              <CategoryGrid
                title={`${selectedMajor.name} 제품군`}
                items={displayedSubcategories}
                getMeta={(item) => {
                  const count = getSubtreeManualCount(item);
                  return count > 0 ? `${count.toLocaleString()}개 설명서` : "준비 중";
                }}
                onPress={selectSub}
              />
            </>
          ) : null}

          {facets === null ? (
            <View style={styles.listActions}>
              <Text accessibilityRole="alert" color="textSecondary">제조사 목록을 불러오지 못했어요.</Text>
              <Button label="제조사 다시 불러오기" size="sm" variant="secondary" onPress={() => setFacetAttempt(current => current + 1)} />
            </View>
          ) : null}
          {facets && facets.manufacturers.length > 0 ? (
            <View style={styles.filterBar}>
              <Chip
                label={isSearching ? "전체 제조사" : `전체 제조사 ${facets.total.toLocaleString()}`}
                active={!selectedManufacturerId}
                onPress={() => setSelectedManufacturerId(null)}
              />
              {facets.manufacturers.map((manufacturer) => (
                <Chip
                  key={manufacturer.id}
                  label={isSearching ? manufacturer.name : `${manufacturer.name} ${manufacturer.count.toLocaleString()}`}
                  active={selectedManufacturerId === manufacturer.id}
                  onPress={() => setSelectedManufacturerId(manufacturer.id)}
                />
              ))}
            </View>
          ) : null}

          <ManualResults
            key={JSON.stringify([searchQuery, activeCategory?.id, selectedManufacturerId])}
            query={searchQuery}
            pendingQuery={query.trim() !== debouncedQuery}
            categoryId={activeCategory?.id}
            manufacturerId={selectedManufacturerId ?? undefined}
            title={
              searchQuery
                ? `‘${searchQuery}’ 검색 결과`
                : activeCategory
                  ? `${activeCategory.name} 설명서`
                  : "최근 등록된 설명서"
            }
            onAskManual={askAboutManual}
            emptyTitle={searchQuery ? "일치하는 설명서가 없습니다" : "등록된 설명서가 없습니다"}
            emptyDescription={searchQuery ? "다른 모델명으로 찾아보거나 제품 분류와 제조사를 바꿔 보세요." : "필요한 설명서를 요청해 주세요."}
            emptyAction={(
              <Button label="설명서 요청하기" leadingIcon="add-outline" onPress={() => router.navigate({
                pathname: "/manual-request",
                params: manualRequestParams(searchQuery, selectedSub?.name, selectedManufacturer?.name)
              })} />
            )}
          />
        </>
      )}
    </Screen>
  );
}

type ManualResultsProps = Omit<ComponentProps<typeof ManualList>, "manuals" | "loading"> & {
  query?: string;
  pendingQuery?: boolean;
  categoryId?: string;
  manufacturerId?: string;
};

type ManualPage = {
  offset: number;
  attempt: number;
  manuals: ManualSummary[];
  hasMore: boolean;
  failed?: boolean;
};

function ManualResults({ query, pendingQuery, categoryId, manufacturerId, ...list }: ManualResultsProps) {
  const styles = useStyles();
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<ManualPage>();
  const loading = page?.offset !== offset || page.attempt !== attempt;
  const failed = !loading && page?.failed;

  useEffect(() => {
    const controller = new AbortController();
    void searchDbManuals({ q: query, categoryId, manufacturerId, offset, limit: manualPageSize + 1 }, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setPage((previous) => {
          const existing = offset === 0 ? [] : previous?.manuals ?? [];
          const ids = new Set(existing.map(({ id }) => id));
          const next = rows.slice(0, manualPageSize).filter(({ id }) => !ids.has(id));
          return { offset, attempt, manuals: [...existing, ...next], hasMore: rows.length > manualPageSize };
        });
      }).catch(() => {
        if (controller.signal.aborted) return;
        setPage((previous) => ({
          offset, attempt, manuals: previous?.manuals ?? [], hasMore: previous?.hasMore ?? false, failed: true
        }));
      });
    return () => controller.abort();
  }, [query, categoryId, manufacturerId, offset, attempt]);

  function retry() {
    setAttempt(attempt + 1);
  }

  if (pendingQuery) return <Text style={styles.loading} color="textSecondary" accessibilityLiveRegion="polite">설명서를 찾고 있어요…</Text>;

  if (offset === 0 && failed) {
    return (
      <View style={styles.error}>
        <Text accessibilityRole="alert" color="textSecondary">설명서를 불러오지 못했어요. 연결 상태를 확인해 주세요.</Text>
        <Button label="다시 시도" onPress={retry} />
      </View>
    );
  }

  return (
    <>
      <ManualList {...list} manuals={page?.manuals ?? []} loading={offset === 0 && loading} />
      {page?.hasMore ? (
        <View style={styles.listActions}>
          {failed ? <Text accessibilityRole="alert" color="textSecondary">다음 설명서를 불러오지 못했어요.</Text> : null}
          <Button
            label={failed ? "다시 시도" : "설명서 더 보기"}
            accessibilityLabel={loading ? "설명서 불러오는 중" : undefined}
            loading={loading}
            variant="secondary"
            onPress={failed ? retry : () => setOffset(offset + manualPageSize)}
          />
        </View>
      ) : null}
      {query && !loading && !failed && page?.manuals.length && list.emptyAction ? (
        <View style={styles.listActions}>
          <Text color="textSecondary" variant="caption">찾는 제품이 없나요?</Text>
          {list.emptyAction}
        </View>
      ) : null}
    </>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  nav: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginBottom: spacing.md
  },
  loading: { marginTop: spacing.xl, textAlign: "center" },
  scopeBar: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.xs },
  error: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xxl, backgroundColor: colors.background },
  listActions: { alignItems: "center", gap: spacing.xs, marginTop: spacing.md },
  filterBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.md
  }
}));
