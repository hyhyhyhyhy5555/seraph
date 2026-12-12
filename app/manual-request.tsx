import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { Button, Card, Screen, Text, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { getManualRequestPrefill, manualRequestLimits, submitManualRequest } from "@/lib/manualRequests";
import { spacing } from "@/theme/tokens";

type RequestState = { status: "idle" | "sending" | "sent" } | { status: "failed"; message: string };

export default function ManualRequestScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productName?: string | string[]; returnTo?: string | string[] }>();
  const [productName, setProductName] = useState(() => getManualRequestPrefill(params.productName));
  const [manufacturerName, setManufacturerName] = useState("");
  const [modelName, setModelName] = useState("");
  const [state, setState] = useState<RequestState>({ status: "idle" });
  const submitted = useRef(false);
  const sending = state.status === "sending";
  const returningToChat = params.returnTo === "chat";
  const backLabel = returningToChat ? "채팅으로 돌아가기" : "검색으로 돌아가기";
  const returnToSource = () => router.dismissTo(returningToChat ? "/chat" : "/");

  async function submit() {
    if (submitted.current || !productName.trim()) return;
    submitted.current = true;
    setState({ status: "sending" });
    Keyboard.dismiss();
    try {
      await submitManualRequest({ productName, manufacturerName, modelName });
      setState({ status: "sent" });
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
      <Screen scroll contentContainerStyle={styles.page}>
        <Card padding="lg" style={styles.form}>
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" variant="title">설명서 요청을 접수했어요</Text>
          <Text color="textSecondary">{productName.trim()}의 설명서를 찾을 때 요청을 참고할게요.</Text>
          <Button label={backLabel} onPress={returnToSource} />
        </Card>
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
      <View style={styles.heading}>
        <Text accessibilityRole="header" variant="display">설명서 요청</Text>
        <Text color="textSecondary">제품 라벨의 모델명을 함께 적으면 맞는 설명서를 찾기 쉬워요.</Text>
      </View>
      <Card padding="lg" style={styles.form}>
        <TextField
          label="제품명 (필수)"
          disabled={sending}
          maxLength={manualRequestLimits.productName}
          onChangeText={setProductName}
          value={productName}
        />
        <TextField
          label="제조사 (선택)"
          disabled={sending}
          maxLength={manualRequestLimits.manufacturerName}
          onChangeText={setManufacturerName}
          value={manufacturerName}
        />
        <TextField
          label="모델명 (선택)"
          autoCorrect={false}
          disabled={sending}
          maxLength={manualRequestLimits.modelName}
          onChangeText={setModelName}
          onSubmitEditing={() => void submit()}
          returnKeyType="send"
          value={modelName}
        />
        {state.status === "failed" ? (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" color="danger">{state.message}</Text>
        ) : null}
        <Button
          disabled={!productName.trim()}
          label={sending ? "요청 보내는 중" : "요청 보내기"}
          loading={sending}
          onPress={() => void submit()}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md, maxWidth: 640 },
  heading: { gap: spacing.xs },
  back: { alignSelf: "flex-start" },
  form: { gap: spacing.md }
});
