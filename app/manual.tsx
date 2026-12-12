import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { ManualSourceCredit } from "@/components/ManualSourceCredit";
import { Button, Card, EmptyState, Screen, Text } from "@/components/ui";
import { ApiError, getManualOverview, type ManualOverview } from "@/lib/api";
import { spacing } from "@/theme/tokens";

type DetailState =
  | { status: "loading" | "missing" | "error" }
  | { status: "ready"; manual: ManualOverview };

export default function ManualScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === "string" ? params.id : "";
  return <ManualDetail key={id} id={id} />;
}

function ManualDetail({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<DetailState>({ status: id ? "loading" : "missing" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;

    const controller = new AbortController();
    setState({ status: "loading" });
    void getManualOverview(id, controller.signal).then(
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
  }, [id, attempt]);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <Screen scroll>
      <View style={styles.page}>
        <Button
          label={router.canGoBack() ? "검색 결과" : "검색으로"}
          leadingIcon="arrow-back"
          variant="ghost"
          style={styles.action}
          onPress={goBack}
        />
        {state.status === "loading" ? <Text accessibilityLiveRegion="polite">설명서 정보를 불러오는 중입니다.</Text> : null}
        {state.status === "missing" ? <EmptyState title="설명서를 찾을 수 없습니다" description="검색에서 제품을 다시 찾아주세요." /> : null}
        {state.status === "error" ? (
          <>
            <EmptyState title="설명서 정보를 불러오지 못했습니다" description="연결 상태를 확인하고 다시 시도해주세요." />
            <Button label="다시 시도" style={styles.action} onPress={() => setAttempt((current) => current + 1)} />
          </>
        ) : null}
        {state.status === "ready" ? <ManualContent manual={state.manual} /> : null}
      </View>
    </Screen>
  );
}

function ManualContent({ manual }: { manual: ManualOverview }) {
  const router = useRouter();
  const [linkError, setLinkError] = useState(false);
  const title = manual.modelName || manual.title;
  const product = [manual.manufacturer?.name, manual.category.name].filter(Boolean).join(" · ");
  const mainSourceUrl = manual.revisions.some((revision) => revision.sourceUrl === manual.sourceUrl) ? null : manual.sourceUrl;
  const mainPdfUrl = manual.revisions.some((revision) => revision.pdfUrl === manual.pdfUrl) ? null : manual.pdfUrl;
  const hasLinks = Boolean(manual.sourceUrl || manual.pdfUrl || manual.revisions.some(({ sourceUrl, pdfUrl }) => sourceUrl || pdfUrl));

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
    <>
      <View style={styles.hero}>
        <Text variant="label" color="textSecondary">{product}</Text>
        <Text accessibilityRole="header" variant="display">{title}</Text>
        {manual.title !== title ? <Text variant="bodyStrong">{manual.title}</Text> : null}
        {manual.summary?.trim() ? <Text color="textSecondary">{manual.summary}</Text> : null}
        {manual.aiStatus === "ready" ? (
          <Button
            label="이 설명서로 AI 질문"
            leadingIcon="sparkles-outline"
            style={styles.action}
            onPress={() => router.push({
              pathname: "/chat",
              params: { manualId: manual.id }
            })}
          />
        ) : (
          <Text color="textSecondary">
            {manual.aiStatus === "pending" ? "설명서를 준비 중입니다" : "이 설명서로 AI 질문을 사용할 수 없습니다"}
          </Text>
        )}
      </View>
      <View style={styles.revisions}>
        <Text accessibilityRole="header" variant="title">사용설명서</Text>
        {manual.revisions.map((revision) => {
          const version = revision.softwareVersion || revision.versionLabel || manual.title;
          return (
            <Card key={revision.id} style={styles.revision}>
              <Text variant="heading">{version}</Text>
              <Text variant="caption" color="textSecondary">
                {[revision.languageCode === "ko" ? "한국어" : revision.languageCode, revision.pageCount && `${revision.pageCount}쪽`].filter(Boolean).join(" · ")}
              </Text>
              {revision.aiStatus === "ready" ? (
                <Button
                  label="이 판본으로 AI 질문"
                  accessibilityLabel={`${version} 판본으로 AI 질문`}
                  variant="secondary"
                  style={styles.action}
                  onPress={() => router.push({ pathname: "/chat", params: { manualId: manual.id, revisionId: revision.id } })}
                />
              ) : null}
              <ManualLinks sourceUrl={revision.sourceUrl} pdfUrl={revision.pdfUrl} onOpen={openLink} />
              <ManualSourceCredit attribution={revision.attribution} onOpen={openLink} />
            </Card>
          );
        })}
        <ManualLinks sourceUrl={mainSourceUrl} pdfUrl={mainPdfUrl} onOpen={openLink} />
        {!hasLinks ? <Text color="textSecondary">열 수 있는 원문이 아직 없습니다</Text> : null}
        {linkError ? <Text accessibilityRole="alert" color="danger">설명서 링크를 열지 못했습니다.</Text> : null}
      </View>
    </>
  );
}

function ManualLinks({ sourceUrl, pdfUrl, onOpen }: Pick<ManualOverview, "sourceUrl" | "pdfUrl"> & {
  onOpen: (url: string) => Promise<void>;
}) {
  if (!sourceUrl && !pdfUrl) return null;

  return (
    <View style={styles.links}>
      {sourceUrl ? <Button label="원문 열기" variant="link" trailingIcon="open-outline" onPress={() => void onOpen(sourceUrl)} /> : null}
      {pdfUrl ? <Button label="PDF 열기" variant="secondary" leadingIcon="document-outline" onPress={() => void onOpen(pdfUrl)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  hero: { gap: spacing.sm },
  action: { alignSelf: "flex-start" },
  revisions: { gap: spacing.sm },
  revision: { gap: spacing.xs },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }
});
