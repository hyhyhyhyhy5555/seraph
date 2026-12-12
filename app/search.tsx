import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Brand, Button, Chip, IconButton, Screen, Text, TextField, type IconName } from "@/components/ui";
import { CategoryGrid, ManualList, SearchPath } from "@/features/search";
import { findProductCategory } from "@/features/search/products";
import {
  getCategories,
  searchDbManuals,
  type Category,
  type ManualSummary
} from "@/lib/api";
import { getManualRequestPrefill } from "@/lib/manualRequests";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useHydrated, useResponsiveLayout } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

const majorCategoryIcons: Record<string, IconName> = {
  appliances: "home-outline",
  "digital-mobile": "phone-portrait-outline",
  "tv-audio": "tv-outline",
  computer: "laptop-outline"
};

function getSubtreeManualCount(category: Category): number {
  return category.manualCount + category.children.reduce((sum, child) => sum + getSubtreeManualCount(child), 0);
}

export default function SearchScreen() {
  return useHydrated() ? <SearchResults /> : null;
}

function SearchResults() {
  const styles = useStyles();
  const { width } = useResponsiveLayout();
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; product?: string }>();
  const initialQuery = typeof params.q === "string" ? params.q.trim() : "";
  const [product, setProduct] = useState(typeof params.product === "string" ? params.product : "");
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [categories, setCategories] = useState<Category[]>();
  const [categoryFailed, setCategoryFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [manuals, setManuals] = useState<ManualSummary[]>([]);
  const [emptySearchQuery, setEmptySearchQuery] = useState<string | null>(null);
  const [loadingManuals, setLoadingManuals] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedMajorId, setSelectedMajorId] = useState<string | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedManufacturerId, setSelectedManufacturerId] = useState<string | null>(null);
  const [showEmptySubcategories, setShowEmptySubcategories] = useState(false);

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
    } else {
      // A shortcut can still find matching titles before it has its own category.
      setQuery(product);
      setDebouncedQuery(product);
    }
    setProduct("");
  }, [product, categories]);

  const selectedMajor = useMemo(
    () => categories?.find((category) => category.id === selectedMajorId) ?? null,
    [categories, selectedMajorId]
  );

  const selectedSub = useMemo(
    () => selectedMajor?.children.find((category) => category.id === selectedSubId) ?? null,
    [selectedMajor, selectedSubId]
  );

  const isSearching = debouncedQuery.length > 0;
  const activeCategoryId = isSearching ? undefined : (selectedSub?.id ?? selectedMajor?.id);

  useEffect(() => {
    if (product) return;
    const controller = new AbortController();
    setLoadingManuals(true);
    setApiError(null);
    setManuals([]);
    setEmptySearchQuery(null);
    void searchDbManuals({
      q: debouncedQuery || undefined,
      categoryId: activeCategoryId,
      limit: isSearching || activeCategoryId ? 100 : 20
    }, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setManuals(rows);
        setEmptySearchQuery(isSearching && rows.length === 0 ? debouncedQuery : null);
        setApiError(null);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setManuals([]);
        setApiError("설명서를 불러오지 못했어요. 연결 상태를 확인해 주세요.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingManuals(false);
      });
    return () => {
      controller.abort();
    };
  }, [activeCategoryId, debouncedQuery, isSearching, product, attempt]);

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

  const availableManufacturers = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const manual of manuals) {
      if (!manual.manufacturer) continue;
      const existing = counts.get(manual.manufacturer.id);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(manual.manufacturer.id, {
          id: manual.manufacturer.id,
          name: manual.manufacturer.name,
          count: 1
        });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
  }, [manuals]);

  const selectedManufacturer = useMemo(
    () => availableManufacturers.find((item) => item.id === selectedManufacturerId) ?? null,
    [availableManufacturers, selectedManufacturerId]
  );

  const visibleManuals = useMemo(() => {
    if (!selectedManufacturerId) return manuals;
    return manuals.filter((manual) => manual.manufacturer?.id === selectedManufacturerId);
  }, [manuals, selectedManufacturerId]);

  function changeQuery(value: string) {
    setProduct("");
    setQuery(value);
    setSelectedManufacturerId(null);
    if (!value.trim()) setDebouncedQuery("");
  }

  function selectMajor(category: Category) {
    setSelectedMajorId(category.id);
    setSelectedSubId(null);
    setSelectedManufacturerId(null);
    setShowEmptySubcategories(false);
  }

  function selectSub(category: Category) {
    setSelectedSubId(category.id);
    setSelectedManufacturerId(null);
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
        returnKeyType="search"
        value={query}
        endAdornment={query ? (
          <IconButton accessibilityLabel="검색어 지우기" icon="close-circle" onPress={() => changeQuery("")} />
        ) : undefined}
        onChangeText={changeQuery}
        onSubmitEditing={() => setDebouncedQuery(query.trim())}
      />
      {apiError || (!isSearching && categoryFailed) ? (
        <View style={styles.error}>
          <Text accessibilityRole="alert" color="textSecondary">{apiError ?? "제품 목록을 불러오지 못했어요."}</Text>
          <Button label="다시 시도" onPress={() => setAttempt(current => current + 1)} />
        </View>
      ) : product || query.trim() !== debouncedQuery ? (
        <Text style={styles.loading} color="textSecondary" accessibilityLiveRegion="polite">설명서를 찾고 있어요…</Text>
      ) : isSearching ? (
        <ManualList
          title={`‘${debouncedQuery}’ 검색 결과`}
          manuals={manuals}
          loading={loadingManuals}
          onAskManual={askAboutManual}
          emptyTitle="일치하는 설명서가 없습니다"
          emptyDescription="제조사, 제품군 또는 모델명을 다른 표현으로 입력해보세요."
          emptyAction={emptySearchQuery === debouncedQuery && query.trim() === debouncedQuery ? (
            <Button
              label="설명서 요청하기"
              leadingIcon="add-outline"
              onPress={() => router.navigate({
                pathname: "/manual-request",
                params: { productName: getManualRequestPrefill(debouncedQuery) }
              })}
            />
          ) : undefined}
        />
      ) : (
        <>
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

          {!selectedMajor ? (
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

          {selectedMajor && !selectedSub ? (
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

          {selectedSub && availableManufacturers.length > 0 ? (
            <View style={styles.filterBar}>
              <Chip
                label={`전체 제조사 ${manuals.length}`}
                active={!selectedManufacturerId}
                onPress={() => setSelectedManufacturerId(null)}
              />
              {availableManufacturers.map((manufacturer) => (
                <Chip
                  key={manufacturer.id}
                  label={`${manufacturer.name} ${manufacturer.count}`}
                  active={selectedManufacturerId === manufacturer.id}
                  onPress={() => setSelectedManufacturerId(manufacturer.id)}
                />
              ))}
            </View>
          ) : null}

          <ManualList
            title={
              selectedSub
                ? `${selectedSub.name} 설명서`
                : selectedMajor
                  ? `${selectedMajor.name} 설명서`
                  : "최근 등록된 설명서"
            }
            manuals={visibleManuals}
            loading={loadingManuals}
            onAskManual={askAboutManual}
            emptyTitle="등록된 설명서가 없습니다"
            emptyDescription="필요한 설명서를 요청해 주세요."
            emptyAction={<Button label="설명서 요청하기" leadingIcon="add-outline" onPress={() => router.navigate({ pathname: "/manual-request", params: { productName: selectedSub?.name ?? "" } })} />}
          />
        </>
      )}
    </Screen>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  nav: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginBottom: spacing.md
  },
  loading: { marginTop: spacing.xl, textAlign: "center" },
  error: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xxl, backgroundColor: colors.background },
  filterBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.md
  }
}));
