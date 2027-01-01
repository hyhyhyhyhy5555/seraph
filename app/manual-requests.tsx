import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, EmptyState, Screen, ScreenHeader, Text, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  deleteManualRequest,
  getManualRequestStatus,
  listManualRequestReceipts,
  manualRequestLimits,
  parseManualRequestId,
  removeManualRequestReceipt,
  updateManualRequestDetails,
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
  const [removed, setRemoved] = useState(false);

  function removeFromHistory(id: string) {
    setHistory((current) => current.phase === "ready"
      ? { phase: "ready", receipts: current.receipts.filter((item) => item.id !== id) }
      : current);
    setRemoved(true);
    router.setParams({ id: undefined });
  }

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
      {removed && !hasSelection ? <Text accessibilityLiveRegion="polite">요청과 접수 내역을 삭제했어요.</Text> : null}
      {receipts && hasSelection && (selected
        ? <ManualRequestDetail key={selected.id} receipt={selected} onRemoved={removeFromHistory} />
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

function ManualRequestDetail({ receipt, onRemoved }: { receipt: ManualRequestReceipt; onRemoved: (id: string) => void }) {
  const router = useRouter();
  const [state, setState] = useState<StatusState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [manufacturerName, setManufacturerName] = useState("");
  const [modelName, setModelName] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletion, setDeletion] = useState<"confirm" | "removing" | "failed" | "localFailed">();
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const updateController = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    setSaving(false);
    void getManualRequestStatus(receipt, controller.signal).then(
      (request) => {
        if (controller.signal.aborted) return;
        setManufacturerName(request.manufacturerName ?? "");
        setModelName(request.modelName ?? "");
        setState({ phase: "ready", request });
      },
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
    return () => {
      controller.abort();
      updateController.current?.abort();
      updateController.current = undefined;
    };
  }, [receipt, attempt]);

  function refresh() {
    if (updateController.current) return;
    setFeedback(undefined);
    setState({ phase: "loading" });
    setAttempt((current) => current + 1);
  }

  const request = state.phase === "ready" ? state.request : undefined;
  const manual = request?.manual;
  const editable = request?.status === "open" || request?.status === "searching";
  const productDetails = request && [request.manufacturerName, request.modelName].filter(Boolean).join(" · ");
  const changedManufacturer = manufacturerName.trim() && manufacturerName.trim() !== (request?.manufacturerName ?? "").trim() ? manufacturerName.trim() : undefined;
  const changedModel = modelName.trim() && modelName.trim() !== (request?.modelName ?? "").trim() ? modelName.trim() : undefined;
  const manufacturerTooLong = (changedManufacturer?.length ?? 0) > manualRequestLimits.manufacturerName;
  const modelTooLong = (changedModel?.length ?? 0) > manualRequestLimits.modelName;
  const canSave = editable && Boolean(changedManufacturer || changedModel) && !manufacturerTooLong && !modelTooLong;

  async function removeRequest() {
    if (!deletion || updateController.current) return;
    const controller = new AbortController();
    updateController.current = controller;
    let serverDeleted = deletion === "localFailed";
    setDeletion("removing");
    try {
      if (!serverDeleted) await deleteManualRequest(receipt, controller.signal);
      serverDeleted = true;
      await removeManualRequestReceipt(receipt);
      if (!controller.signal.aborted) onRemoved(receipt.id);
    } catch {
      if (!controller.signal.aborted) setDeletion(serverDeleted ? "localFailed" : "failed");
    } finally {
      if (updateController.current === controller) updateController.current = undefined;
    }
  }

  async function saveDetails() {
    if (!canSave || updateController.current) return;
    const controller = new AbortController();
    updateController.current = controller;
    setSaving(true);
    setFeedback(undefined);
    try {
      const updated = await updateManualRequestDetails(receipt, { manufacturerName: changedManufacturer, modelName: changedModel }, controller.signal);
      if (controller.signal.aborted) return;
      setManufacturerName(updated.manufacturerName ?? "");
      setModelName(updated.modelName ?? "");
      setState({ phase: "ready", request: updated });
      setFeedback({ message: "제품 정보를 저장했어요." });
    } catch (error) {
      if (controller.signal.aborted) return;
      let message = "제품 정보를 저장하지 못했어요. 다시 시도해 주세요.";
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setFeedback({ message: "요청 상태가 바뀌어 저장하지 못했어요.", error: true });
          setState({ phase: "loading" });
          setAttempt((current) => current + 1);
          return;
        }
        if (error.status === 404) message = "이 요청의 상태를 확인할 수 없어요.";
        if (error.status === 400) message = "제조사와 모델명을 다시 확인해 주세요.";
        if (error.status === 429) message = error.retryAfterSeconds
          ? `요청이 많아요. ${error.retryAfterSeconds}초 후에 다시 시도해 주세요.`
          : "요청이 많아요. 잠시 후에 다시 시도해 주세요.";
      }
      setFeedback({ message, error: true });
    } finally {
      if (updateController.current === controller) {
        updateController.current = undefined;
        setSaving(false);
      }
    }
  }

  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" variant="heading">{receipt.productName}</Text>
        {!editable && productDetails ? <Text color="textSecondary">{productDetails}</Text> : null}
        <Text color="textSecondary" variant="caption">{receiptDate.format(new Date(receipt.createdAt))}</Text>
        {deletion ? (
          <View style={styles.details}>
            <Text variant="heading">이 요청을 삭제할까요?</Text>
            <Text>서버의 요청과 이 기기의 접수 내역이 삭제돼요. 이미 등록된 설명서는 그대로 볼 수 있어요.</Text>
            {deletion === "failed" || deletion === "localFailed" ? (
              <Text color="danger" accessibilityRole="alert">
                {deletion === "localFailed" ? "서버의 요청은 삭제했어요. 기기의 접수 내역 삭제를 다시 시도해 주세요." : "서버에서 삭제를 확인하지 못했어요. 다시 시도해 주세요."}
              </Text>
            ) : null}
            <Button label={deletion === "localFailed" ? "기기 기록 삭제 재시도" : "요청과 내역 삭제"}
              loading={deletion === "removing"} onPress={() => void removeRequest()} />
            {deletion !== "localFailed" ? (
              <Button label="취소" disabled={deletion === "removing"} variant="secondary" onPress={() => setDeletion(undefined)} />
            ) : null}
          </View>
        ) : null}
        <View style={[styles.card, deletion && styles.hidden]}>
        {state.phase === "loading" ? <Text accessibilityLiveRegion="polite">요청 상태를 확인하고 있어요.</Text> : null}
        {state.phase === "failed" ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite">{state.message}</Text> : null}
        {request ? (
          <Text accessibilityLiveRegion="polite" variant="bodyStrong">{statusLabels[request.status]}</Text>
        ) : null}
        {editable ? (
          <View style={styles.details}>
            {(!request.manufacturerName?.trim() || !request.modelName?.trim()) ? (
              <Text color="textSecondary" variant="caption">제조사와 모델명을 알려 주시면 설명서를 더 정확하게 찾을 수 있어요.</Text>
            ) : null}
            <TextField
              label="제조사"
              disabled={saving}
              maxLength={manualRequestLimits.manufacturerName}
              error={manufacturerTooLong ? "120자 이내로 입력해 주세요." : undefined}
              value={manufacturerName}
              onChangeText={(value) => { setManufacturerName(value); setFeedback(undefined); }}
            />
            <TextField
              label="모델명"
              autoCorrect={false}
              disabled={saving}
              maxLength={manualRequestLimits.modelName}
              error={modelTooLong ? "120자 이내로 입력해 주세요." : undefined}
              value={modelName}
              onChangeText={(value) => { setModelName(value); setFeedback(undefined); }}
            />
            {((request.manufacturerName && !manufacturerName.trim()) || (request.modelName && !modelName.trim())) ? (
              <Text color="textSecondary" variant="caption">비워 둔 항목은 기존 정보를 유지해요.</Text>
            ) : null}
            <Button label="제품 정보 저장" disabled={!canSave} loading={saving} onPress={() => void saveDetails()} />
          </View>
        ) : null}
        {feedback ? (
          <Text accessibilityRole={feedback.error ? "alert" : undefined} accessibilityLiveRegion="polite" color={feedback.error ? "danger" : "textSecondary"}>{feedback.message}</Text>
        ) : null}
        {request?.status === "added" && !manual ? <Text color="textSecondary">현재 이 설명서로 질문할 수 없어요.</Text> : null}
        {manual ? (
          <Button label="AI에게 질문하기" leadingIcon="sparkles-outline" onPress={() => router.push({
            pathname: "/chat",
            params: manual
          })} />
        ) : null}
        {state.phase !== "loading" ? (
          <Button label="다시 불러오기" disabled={saving} variant="secondary" style={styles.action} onPress={refresh} />
        ) : null}
        {request ? (
          <Button label="요청 삭제" variant="ghost" style={styles.action} disabled={saving} onPress={() => setDeletion("confirm")} />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 720, gap: spacing.md },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  card: { gap: spacing.sm },
  hidden: { display: "none" },
  details: { gap: spacing.md },
  action: { alignSelf: "flex-start", maxWidth: "100%" }
});
