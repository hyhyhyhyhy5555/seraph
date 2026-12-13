import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, EmptyState, Screen, ScreenHeader, Text } from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  getManualRequestStatus,
  listManualRequestReceipts,
  parseManualRequestId,
  type ManualRequestReceipt,
  type ManualRequestStatus
} from "@/lib/manualRequests";
import { useHydrated } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

type HistoryState = { phase: "loading" | "failed" } | { phase: "ready"; receipts: ManualRequestReceipt[] };
type StatusState = { phase: "loading" } | { phase: "failed"; message: string }
  | { phase: "ready"; request: ManualRequestStatus };

const statusLabels = {
  open: "접수 완료",
  searching: "설명서 찾는 중",
  added: "설명서 등록 완료",
  rejected: "설명서를 등록하지 못했어요"
} satisfies Record<ManualRequestStatus["status"], string>;

const receiptDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });

export default function ManualRequestHistoryScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  if (!useHydrated()) return null;
  return <ManualRequestHistory requestedId={parseManualRequestId(params.id)} hasSelection={params.id !== undefined} />;
}

function ManualRequestHistory({ requestedId, hasSelection }: { requestedId?: string; hasSelection: boolean }) {
  const router = useRouter();
  const [history, setHistory] = useState<HistoryState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void listManualRequestReceipts().then(
      (receipts) => { if (active) setHistory({ phase: "ready", receipts }); },
      () => { if (active) setHistory({ phase: "failed" }); }
    );
    return () => { active = false; };
  }, [attempt]);

  function goBack() {
    if (hasSelection) router.setParams({ id: undefined });
    else if (router.canGoBack()) router.back();
    else router.replace("/menu");
  }

  const receipts = history.phase === "ready" ? history.receipts : undefined;
  const selected = receipts?.find(({ id }) => id === requestedId);

  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <Button
        label={hasSelection ? "요청 내역" : "뒤로"}
        leadingIcon="arrow-back"
        variant="ghost"
        style={styles.back}
        onPress={goBack}
      />
      <ScreenHeader title="설명서 요청 내역" description="이 기기에서 접수한 요청을 확인할 수 있어요." />
      {history.phase === "loading" ? <Text accessibilityLiveRegion="polite">요청 내역을 불러오고 있어요.</Text> : null}
      {history.phase === "failed" ? (
        <>
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite">이 기기에 저장된 요청 내역을 읽지 못했어요.</Text>
          <Button label="다시 불러오기" variant="secondary" onPress={() => {
            setHistory({ phase: "loading" });
            setAttempt((current) => current + 1);
          }} />
        </>
      ) : null}
      {receipts && hasSelection && (selected
        ? <ManualRequestDetail key={selected.id} receipt={selected} />
        : <EmptyState title="요청 내역을 찾을 수 없어요" description="접수한 기기에서 요청 내역을 열어 주세요." />)}
      {receipts && !hasSelection && receipts.map((receipt) => (
        <Card key={receipt.id} style={styles.card}>
          <Text variant="bodyStrong">{receipt.productName}</Text>
          <Text color="textSecondary" variant="caption">{receiptDate.format(new Date(receipt.createdAt))}</Text>
          <Button
            accessibilityLabel={`${receipt.productName} 요청 상태 확인`}
            label="상태 확인"
            variant="secondary"
            style={styles.action}
            trailingIcon="chevron-forward"
            onPress={() => router.setParams({ id: receipt.id })}
          />
        </Card>
      ))}
      {receipts?.length === 0 && !hasSelection ? (
        <>
          <EmptyState title="접수한 요청이 없어요" description="찾는 제품이 없으면 설명서 등록을 요청할 수 있어요." />
          <Button label="설명서 요청하기" onPress={() => router.push("/manual-request")} />
        </>
      ) : null}
    </Screen>
  );
}

function ManualRequestDetail({ receipt }: { receipt: ManualRequestReceipt }) {
  const router = useRouter();
  const [state, setState] = useState<StatusState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getManualRequestStatus(receipt, controller.signal).then(
      (request) => { if (!controller.signal.aborted) setState({ phase: "ready", request }); },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        let message = "요청 상태를 확인하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.";
        if (error instanceof ApiError && error.status === 404) message = "이 요청의 상태를 확인할 수 없어요.";
        if (error instanceof ApiError && error.status === 429) {
          message = error.retryAfterSeconds
            ? `요청이 많아요. ${error.retryAfterSeconds}초 후에 다시 확인해 주세요.`
            : "요청이 많아요. 잠시 후에 다시 확인해 주세요.";
        }
        setState({ phase: "failed", message });
      }
    );
    return () => controller.abort();
  }, [receipt, attempt]);

  function refresh() {
    setState({ phase: "loading" });
    setAttempt((current) => current + 1);
  }

  const request = state.phase === "ready" ? state.request : undefined;
  const manual = request?.manual;
  const productDetails = request && [request.manufacturerName, request.modelName].filter(Boolean).join(" · ");

  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" variant="heading">{receipt.productName}</Text>
      {productDetails ? <Text color="textSecondary">{productDetails}</Text> : null}
      <Text color="textSecondary" variant="caption">{receiptDate.format(new Date(receipt.createdAt))}</Text>
      {state.phase === "loading" ? <Text accessibilityLiveRegion="polite">요청 상태를 확인하고 있어요.</Text> : null}
      {state.phase === "failed" ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite">{state.message}</Text> : null}
      {request ? (
        <Text accessibilityLiveRegion="polite" variant="bodyStrong">{statusLabels[request.status]}</Text>
      ) : null}
      {request?.status === "added" && !manual ? <Text color="textSecondary">현재 이 설명서로 질문할 수 없어요.</Text> : null}
      {manual ? (
        <Button label="AI에게 질문하기" leadingIcon="sparkles-outline" onPress={() => router.push({
          pathname: "/chat",
          params: manual
        })} />
      ) : null}
      {state.phase !== "loading" ? (
        <Button label="다시 불러오기" variant="secondary" style={styles.action} onPress={refresh} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 720, gap: spacing.md },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  card: { gap: spacing.sm },
  action: { alignSelf: "flex-start", maxWidth: "100%" }
});
