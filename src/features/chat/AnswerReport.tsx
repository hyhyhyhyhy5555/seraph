import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Button, Text, TextField } from "@/components/ui";
import { ApiError, type ChatAnswerReportReason } from "@/lib/api";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { radii, sizes, spacing } from "@/theme/tokens";

export type AnswerReportSubmit = (messageId: string, reason: ChatAnswerReportReason, detail: string | undefined, signal: AbortSignal) => Promise<unknown>;

const reasons: { value: ChatAnswerReportReason; label: string }[] = [
  { value: "incorrect", label: "잘못된 정보" },
  { value: "unsafe", label: "위험한 안내" },
  { value: "offensive", label: "불쾌하거나 유해한 표현" },
  { value: "other", label: "기타" }
];

export function AnswerReport({ messageId, onSubmit }: { messageId: string; onSubmit: AnswerReportSubmit }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ChatAnswerReportReason>();
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [received, setReceived] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function cancel() {
    setOpen(false);
    setReason(undefined);
    setDetail("");
    setError(undefined);
  }

  async function submit() {
    if (!reason || request.current || received) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(messageId, reason, detail.trim() || undefined, controller.signal);
      if (!controller.signal.aborted) setReceived(true);
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && cause.status === 404) {
        setError("이 답변의 신고 권한을 확인할 수 없어요.");
      } else if (cause instanceof ApiError && cause.status === 429) {
        setError(cause.retryAfterSeconds
          ? `신고 요청이 많아요. 약 ${cause.retryAfterSeconds}초 후 다시 시도해 주세요.`
          : "신고 요청이 많아요. 잠시 후 다시 시도해 주세요.");
      } else {
        setError("신고를 보내지 못했어요. 다시 시도해 주세요.");
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  if (received) return <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">신고가 접수됐어요.</Text>;
  if (!open) return <Button label="답변 신고" variant="ghost" size="sm" style={styles.open} onPress={() => setOpen(true)} />;

  return (
    <View style={styles.panel}>
      <Text variant="label">신고 사유를 선택해 주세요.</Text>
      <View style={styles.actions}>
        {reasons.map((item) => (
          <Pressable
            key={item.value}
            accessibilityLabel={item.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: reason === item.value, disabled: busy }}
            disabled={busy}
            onPress={() => setReason(item.value)}
            style={({ pressed }) => [styles.reason, reason === item.value && styles.selected, pressed && styles.pressed]}
          >
            <Text variant="label" color={reason === item.value ? "signalInk" : "textSecondary"} style={styles.reasonLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextField label="추가 설명 (선택)" placeholder="문제가 되는 내용을 적어 주세요." value={detail} onChangeText={setDetail} maxLength={500} multiline disabled={busy} />
      {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" variant="caption" color="danger">{error}</Text> : null}
      <View style={styles.actions}>
        <Button label={error ? "다시 시도" : "신고 보내기"} size="sm" disabled={!reason} loading={busy} onPress={() => void submit()} />
        <Button label="취소" size="sm" variant="secondary" disabled={busy} onPress={cancel} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  open: { alignSelf: "flex-start" },
  panel: { gap: spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  reason: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
    borderRadius: radii.pill,
    borderWidth: 1,
    minWidth: 64,
    minHeight: sizes.touchTarget,
    maxWidth: "100%",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm
  },
  reasonLabel: { minWidth: 36, textAlign: "center" },
  selected: { backgroundColor: colors.signal, borderColor: colors.signal },
  pressed: { opacity: 0.68 }
}));
