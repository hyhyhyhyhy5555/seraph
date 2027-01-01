import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button, Card, EmptyState, Screen, ScreenHeader, Text } from "@/components/ui";
import { useSavedManuals } from "@/features/search/useSavedManuals";
import { savedManualKey } from "@/lib/savedManuals";
import { useHydrated, useResponsiveLayout } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

export default function SavedManualsScreen() {
  if (!useHydrated()) return null;
  return <SavedManuals />;
}

function SavedManuals() {
  const router = useRouter();
  const { width } = useResponsiveLayout();
  const { state, saving, writeError, update, retry } = useSavedManuals();

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/menu");
  }

  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <Button label="뒤로" leadingIcon="arrow-back" variant="ghost" style={styles.back} onPress={goBack} />
      <ScreenHeader title="저장한 설명서" description="이 기기에 저장한 설명서를 다시 열거나 AI에게 질문할 수 있어요." />
      {state.phase === "loading" ? <Text accessibilityLiveRegion="polite">저장한 설명서를 불러오고 있어요.</Text> : null}
      {state.phase === "failed" ? (
        <>
          <Text accessibilityRole="alert">저장 내역을 불러오지 못했어요.</Text>
          <Button label="다시 불러오기" variant="secondary" onPress={retry} />
        </>
      ) : null}
      {state.phase === "ready" && state.manuals.length === 0 ? (
        <>
          <EmptyState title="저장한 설명서가 없어요" description="제품 상세 화면에서 내 설명서에 저장할 수 있어요." />
          <Button label="설명서 찾기" onPress={() => router.push("/search")} />
        </>
      ) : null}
      {state.phase === "ready" && state.manuals.length > 0 ? (
        <View style={styles.list}>
          {state.manuals.map((manual) => (
            <Card key={savedManualKey(manual)} style={[styles.card, width >= 720 && styles.twoColumns]}>
              <Text variant="heading">{manual.label}</Text>
              <View style={styles.actions}>
                <Button label="AI 질문" accessibilityLabel={`${manual.label} AI 질문`} leadingIcon="sparkles-outline"
                  onPress={() => router.push({ pathname: "/chat", params: {
                    manualId: manual.manualId, modelAlias: manual.modelAlias,
                    ...(manual.revisionId && { revisionId: manual.revisionId })
                  } })} />
                <Button label="설명서 보기" accessibilityLabel={`${manual.label} 설명서 보기`} variant="secondary"
                  onPress={() => router.push({ pathname: "/manual", params: {
                    id: manual.manualId, modelAlias: manual.modelAlias,
                    ...(manual.revisionId && { revisionId: manual.revisionId, returnTo: "saved" })
                  } })} />
                <Button label="삭제" accessibilityLabel={`${manual.label} 저장 내역 삭제`} variant="ghost"
                  disabled={saving} onPress={() => void update(manual, false)} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      {writeError ? <Text accessibilityRole="alert" color="danger">저장 내역을 삭제하지 못했어요. 다시 시도해 주세요.</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 960, gap: spacing.md },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  list: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  card: { flexBasis: "100%", gap: spacing.md },
  twoColumns: { flexBasis: 320, flexGrow: 1, minWidth: 0 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }
});
