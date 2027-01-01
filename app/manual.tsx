import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { ManualSourceCredit } from "@/components/ManualSourceCredit";
import { Button, Card, Chip, EmptyState, Icon, Screen, Text } from "@/components/ui";
import { ManualSaveButton } from "@/features/search/ManualSaveButton";
import { ApiError, getManualOverview, modelIdentity, parseManualModelAlias, type ManualOverview } from "@/lib/api";
import { editionChoicesFor } from "@/lib/manualEdition";
import { savedManualLabel } from "@/lib/savedManuals";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useHydrated, useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

type DetailState =
  | { status: "loading" | "missing" | "error" }
  | { status: "ready"; manual: ManualOverview };

export default function ManualScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; modelAlias?: string | string[]; revisionId?: string | string[]; returnTo?: string }>();
  if (!useHydrated()) return null;
  const id = typeof params.id === "string" ? params.id : "";
  const modelAlias = parseManualModelAlias(params.modelAlias);
  const revisionId = typeof params.revisionId === "string" ? params.revisionId : params.revisionId && "";
  return <ManualDetail key={JSON.stringify({ id, modelAlias })} id={id} modelAlias={modelAlias}
    revisionId={revisionId} returnTo={params.returnTo} />;
}

function ManualDetail({ id, modelAlias, revisionId, returnTo }: {
  id: string;
  modelAlias?: string | null;
  revisionId?: string;
  returnTo?: string;
}) {
  const styles = useStyles();
  const router = useRouter();
  const [state, setState] = useState<DetailState>({ status: id && modelAlias !== null ? "loading" : "missing" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id || modelAlias === null) return;

    const controller = new AbortController();
    setState({ status: "loading" });
    void getManualOverview(id, controller.signal, modelAlias).then(
      (manual) => {
        if (!controller.signal.aborted) setState({ status: "ready", manual });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const missing = error instanceof ApiError && (error.status === 400 || error.status === 404);
        setState({ status: missing ? "missing" : "error" });
      }
    );

    return () => controller.abort();
  }, [id, modelAlias, attempt]);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(returnTo === "chat" ? "/chat" : returnTo === "saved" ? "/saved-manuals" : "/search");
  }

  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <Button
        label={returnTo === "chat" ? "채팅으로 돌아가기" : returnTo === "saved" ? "저장 목록으로 돌아가기" : router.canGoBack() ? "검색 결과" : "검색으로"}
        leadingIcon="arrow-back"
        variant="ghost"
        style={styles.back}
        onPress={goBack}
      />
      {state.status === "loading" ? <Text accessibilityLiveRegion="polite">설명서를 불러오고 있어요.</Text> : null}
      {state.status === "missing" ? <EmptyState title="설명서를 찾을 수 없어요" description="제품명이나 모델명을 다시 검색해 주세요." /> : null}
      {state.status === "error" ? (
        <>
          <EmptyState title="설명서를 불러오지 못했어요" description="연결 상태를 확인하고 다시 시도해 주세요." />
          <Button label="다시 시도" style={styles.action} onPress={() => setAttempt((current) => current + 1)} />
        </>
      ) : null}
      {id && modelAlias !== undefined && (state.status === "missing" || state.status === "error") ? (
        <Button
          label="전체 모델 보기"
          variant="secondary"
          style={styles.action}
          onPress={() => router.setParams({ modelAlias: undefined })}
        />
      ) : null}
      {state.status === "ready" ? (
        <ManualContent manual={state.manual} revisionId={revisionId} returnTo={returnTo}
          modelAlias={modelAlias ? state.manual.matchedModelName ?? undefined : undefined} />
      ) : null}
    </Screen>
  );
}

function ManualContent({ manual, modelAlias, revisionId, returnTo }: {
  manual: ManualOverview;
  modelAlias?: string;
  revisionId?: string;
  returnTo?: string;
}) {
  const styles = useStyles();
  const { width } = useResponsiveLayout();
  const router = useRouter();
  const [linkError, setLinkError] = useState(false);
  const [modelsOpen, setModelsOpen] = useState(false);
  const modelOptions = manual.modelOptions ?? [];
  const selectedModelKey = modelAlias && modelIdentity(modelAlias);
  const title = modelAlias ?? (manual.modelName || manual.title);
  const editions = editionChoicesFor(manual.revisions);
  const selected = editions.find(({ revision }) => revision.id === revisionId);
  const bookmarkAlias = selected?.revision.singleModel ? undefined : modelAlias;
  const savedLabel = savedManualLabel(bookmarkAlias ?? manual.modelName ?? manual.title, selected?.label);
  const revisions = revisionId === undefined ? editions : selected ? [selected] : [];
  const product = [manual.manufacturer?.name, manual.category.name].filter(Boolean).join(" · ");
  const mainSourceUrl = manual.revisions.some((revision) => revision.sourceUrl === manual.sourceUrl) ? null : manual.sourceUrl;
  const mainPdfUrl = manual.revisions.some((revision) => revision.pdfUrl === manual.pdfUrl) ? null : manual.pdfUrl;
  const hasLinks = Boolean(manual.sourceUrl || manual.pdfUrl || manual.revisions.some(({ sourceUrl, pdfUrl }) => sourceUrl || pdfUrl));

  function selectModel(nextAlias?: string) {
    setModelsOpen(false);
    if ((nextAlias && modelIdentity(nextAlias)) !== selectedModelKey) {
      router.setParams({ modelAlias: nextAlias, ...(revisionId !== undefined && { revisionId: undefined }) });
    }
  }

  async function openLink(url: string) {
    setLinkError(false);
    try {
      if (!/^https?:\/\//i.test(url)) throw new Error("Unsupported link protocol");
      await Linking.openURL(url);
    } catch {
      setLinkError(true);
    }
  }

  return (
    <View style={styles.content}>
      <View style={styles.hero}>
        <View style={styles.product}>
          <Icon name="book-outline" color="signalInk" size="sm" />
          <Text variant="label" color="signalInk" style={styles.productName}>{product}</Text>
        </View>
        <Text accessibilityRole="header" variant={width < 360 ? "title" : "display"}>{title}</Text>
        {manual.title !== title ? <Text variant="bodyStrong">{manual.title}</Text> : null}
        {manual.summary?.trim() ? <Text color="textSecondary">{manual.summary}</Text> : null}
        {modelOptions.length > 0 ? (
          <>
            <Button
              label={modelAlias ? "적용 모델 변경" : "적용 모델 선택"}
              variant="secondary"
              size="sm"
              trailingIcon={modelsOpen ? "chevron-up" : "chevron-down"}
              aria-expanded={modelsOpen}
              style={styles.action}
              onPress={() => setModelsOpen((open) => !open)}
            />
            {modelsOpen ? (
              <View style={styles.links}>
                <Chip label="전체 모델" active={modelAlias === undefined} onPress={() => selectModel()} />
                {modelOptions.map((option) => (
                  <Chip
                    key={option}
                    label={option}
                    active={modelIdentity(option) === selectedModelKey}
                    onPress={() => selectModel(option)}
                  />
                ))}
              </View>
            ) : null}
          </>
        ) : null}
        {revisionId !== undefined ? null : manual.aiStatus === "ready" ? (
          <Button
            label="이 설명서로 AI 질문"
            leadingIcon="sparkles-outline"
            style={styles.action}
            onPress={() => router.push({
              pathname: "/chat",
              params: { manualId: manual.id, modelAlias }
            })}
          />
        ) : (
          <Text color="textSecondary">
            {manual.aiStatus === "pending" ? "AI 질문을 준비하고 있어요." : "이 설명서는 AI 질문을 지원하지 않아요."}
          </Text>
        )}
        {revisionId === undefined || selected ? (
          <ManualSaveButton
            key={JSON.stringify([manual.id, modelAlias, revisionId])}
            manual={{ manualId: manual.id, modelAlias: bookmarkAlias, revisionId, label: savedLabel,
              ...(selected?.revision.singleModel && { singleModel: true }) }}
            style={styles.action}
          />
        ) : null}
      </View>
      <View style={styles.revisions}>
        <Text accessibilityRole="header" variant="title">
          {revisionId === undefined ? "사용설명서" : returnTo === "chat" ? "채팅에서 참고한 판본" : returnTo === "saved" ? "저장한 판본" : "선택한 판본"}
        </Text>
        {revisionId !== undefined && !selected ? <Text>참고한 판본을 찾지 못했어요.</Text> : null}
        {revisions.map(({ revision, label, suffix }) => {
          const version = revision.softwareVersion || revision.versionLabel || manual.title;
          return (
            <Card key={revision.id} style={styles.revision}>
              <View style={styles.revisionInfo}>
                <Text variant="heading">{version + suffix}</Text>
                <Text variant="label" color="textSecondary">
                  {[revision.languageCode === "ko" ? "한국어" : revision.languageCode, revision.pageCount && `${revision.pageCount}쪽`].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <View style={styles.links}>
                <ManualLinks sourceUrl={revision.sourceUrl} pdfUrl={revision.pdfUrl} onOpen={openLink} />
                {revisionId === undefined ? (
                  <Button
                    label="판본 상세"
                    accessibilityLabel={`${label} 판본 상세`}
                    variant="secondary"
                    onPress={() => router.setParams({ revisionId: revision.id })}
                  />
                ) : null}
                {revision.aiStatus === "ready" ? (
                  <Button
                    label="이 판본으로 AI 질문"
                    accessibilityLabel={`${label} 판본으로 AI 질문`}
                    variant="secondary"
                    leadingIcon="sparkles-outline"
                    onPress={() => router.push({ pathname: "/chat", params: { manualId: manual.id, revisionId: revision.id, modelAlias } })}
                  />
                ) : null}
              </View>
              <ManualSourceCredit attribution={revision.attribution} onOpen={openLink} />
            </Card>
          );
        })}
        {revisionId !== undefined && (!selected || manual.revisions.length > 1) ? (
          <Button label="전체 판본 보기" variant="secondary" onPress={() => router.setParams({ revisionId: undefined })} />
        ) : null}
        {revisionId === undefined && (mainSourceUrl || mainPdfUrl) ? (
          <View style={styles.links}>
            <ManualLinks sourceUrl={mainSourceUrl} pdfUrl={mainPdfUrl} onOpen={openLink} />
          </View>
        ) : null}
        {(selected ? !selected.revision.sourceUrl && !selected.revision.pdfUrl : revisionId === undefined && !hasLinks) ? (
          <Text color="textSecondary">아직 열 수 있는 원문이 없어요.</Text>
        ) : null}
        {linkError ? <Text accessibilityRole="alert" color="danger">설명서 링크를 열지 못했어요.</Text> : null}
      </View>
    </View>
  );
}

function ManualLinks({ sourceUrl, pdfUrl, onOpen }: Pick<ManualOverview, "sourceUrl" | "pdfUrl"> & {
  onOpen: (url: string) => Promise<void>;
}) {
  return (
    <>
      {sourceUrl ? <Button label="원문 열기" variant="link" trailingIcon="open-outline" onPress={() => void onOpen(sourceUrl)} /> : null}
      {pdfUrl ? <Button label="PDF 열기" variant="secondary" leadingIcon="document-outline" onPress={() => void onOpen(pdfUrl)} /> : null}
    </>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  page: { gap: spacing.md },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  content: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.lg },
  hero: {
    flexBasis: 340,
    flexGrow: 1,
    maxWidth: "100%",
    backgroundColor: colors.primarySoft,
    borderRadius: radii.xl,
    gap: spacing.sm,
    padding: spacing.lg
  },
  product: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.signal,
    borderRadius: radii.pill,
    flexDirection: "row",
    gap: spacing.xs,
    maxWidth: "100%",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs
  },
  productName: { flexShrink: 1 },
  action: { alignSelf: "flex-start", maxWidth: "100%", marginTop: spacing.xs },
  revisions: { flexBasis: 380, flexGrow: 1, maxWidth: "100%", gap: spacing.md },
  revision: { gap: spacing.sm },
  revisionInfo: { gap: spacing.xxs },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }
}));
