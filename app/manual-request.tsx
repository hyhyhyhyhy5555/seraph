import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { Button, Icon, Screen, ScreenHeader, Text, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { getManualRequestPrefill, manualRequestLimits, saveManualRequestReceipt, submitManualRequest } from "@/lib/manualRequests";
import { spacing } from "@/theme/tokens";
import { useHydrated } from "@/theme/responsive";

type RequestState = { status: "idle" | "sending" }
  | { status: "sent"; receiptId?: string }
  | { status: "failed"; message: string };

export default function ManualRequestScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    productName?: string | string[];
    manufacturerName?: string | string[];
    modelName?: string | string[];
    returnTo?: string | string[];
  }>();
  const [productName, setProductName] = useState(() => getManualRequestPrefill(params.productName));
  const [manufacturerName, setManufacturerName] = useState(() => getManualRequestPrefill(params.manufacturerName, manualRequestLimits.manufacturerName));
  const [modelName, setModelName] = useState(() => getManualRequestPrefill(params.modelName, manualRequestLimits.modelName));
  const [state, setState] = useState<RequestState>({ status: "idle" });
  const submitted = useRef(false);
  if (!useHydrated()) return null;
  const sending = state.status === "sending";
  const destination = params.returnTo === "chat" ? "/chat" : params.returnTo === "menu" ? "/menu" : "/";
  const backLabel = destination === "/chat" ? "채팅으로 돌아가기" : destination === "/menu" ? "메뉴로 돌아가기" : "검색으로 돌아가기";
  const returnToSource = () => params.returnTo === undefined && router.canGoBack()
    ? router.back()
    : router.dismissTo(destination);

  async function submit() {
    if (submitted.current || !productName.trim()) return;
    submitted.current = true;
    setState({ status: "sending" });
    Keyboard.dismiss();
    try {
      const receipt = await submitManualRequest({ productName, manufacturerName, modelName });
      const receiptId = receipt ? await saveManualRequestReceipt(receipt).catch(() => undefined) : undefined;
      setState({ status: "sent", receiptId });
    } catch (error) {
      submitted.current = false;
      let message = "설명서 요청을 보내지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.";
      if (error instanceof ApiError && error.status === 429) {
        message = error.retryAfterSeconds
          ? `요청이 많아요. ${error.retryAfterSeconds}초 후에 다시 보내 주세요.`
          : "요청이 많아요. 잠시 후에 다시 보내 주세요.";
      }
      setState({ status: "failed", message });
    }
  }

  if (state.status === "sent") {
    return (
      <Screen scroll contentContainerStyle={[styles.page, styles.confirmation]}>
        <View style={styles.receipt}>
          <Icon name="checkmark-circle" size={64} color="success" />
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" variant="title" style={styles.center}>
            설명서 요청을 접수했어요
          </Text>
          <Text color="textSecondary" style={styles.center}>{productName.trim()}</Text>
          {!state.receiptId ? (
            <Text color="textSecondary" style={styles.center}>이 기기에 요청 내역을 저장하지 못했어요.</Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          {state.receiptId ? (
            <Button label="요청 내역 보기" size="lg" onPress={() => router.push({
              pathname: "/manual-requests",
              params: { id: state.receiptId }
            })} />
          ) : null}
          <Button label={backLabel} size="lg" variant={state.receiptId ? "secondary" : "primary"} onPress={returnToSource} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Button
        label={backLabel}
        leadingIcon="arrow-back"
        variant="ghost"
        style={styles.back}
        onPress={returnToSource}
      />
      <ScreenHeader title="설명서 요청" description="어떤 제품의 설명서가 필요한가요?" />
      <View style={styles.form}>
        <TextField
          label="제품명 (필수)"
          placeholder="예) 드럼 세탁기"
          disabled={sending}
          maxLength={manualRequestLimits.productName}
          onChangeText={setProductName}
          value={productName}
        />
        <View style={styles.optionalFields}>
          <View style={styles.field}>
            <TextField
              label="제조사 (선택)"
              placeholder="예) LG전자"
              disabled={sending}
              maxLength={manualRequestLimits.manufacturerName}
              onChangeText={setManufacturerName}
              value={manufacturerName}
            />
          </View>
          <View style={styles.field}>
            <TextField
              label="모델명 (선택)"
              placeholder="예) FX25EA"
              helperText="제품 라벨에 적힌 모델명을 알려 주시면 더 정확하게 찾을 수 있어요."
              autoCorrect={false}
              disabled={sending}
              maxLength={manualRequestLimits.modelName}
              onChangeText={setModelName}
              onSubmitEditing={() => void submit()}
              returnKeyType="send"
              value={modelName}
            />
          </View>
        </View>
        {state.status === "failed" ? (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" color="danger">{state.message}</Text>
        ) : null}
        <Button
          disabled={!productName.trim()}
          label={sending ? "요청 보내는 중" : "요청 보내기"}
          loading={sending}
          onPress={() => void submit()}
          size="lg"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 720 },
  back: { alignSelf: "flex-start", marginBottom: spacing.sm, paddingHorizontal: 0 },
  form: { gap: spacing.lg },
  optionalFields: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
  field: { flexBasis: 248, flexGrow: 1, maxWidth: "100%" },
  confirmation: { flexGrow: 1, gap: spacing.xl, justifyContent: "center" },
  receipt: { alignItems: "center", gap: spacing.sm },
  actions: { gap: spacing.sm },
  center: { textAlign: "center" }
});
