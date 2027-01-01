import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet } from "react-native";

import { Button, Screen, ScreenHeader, Text, TextField } from "@/components/ui";
import { API_URL, ApiError } from "@/lib/api";
import { useHydrated } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

export default function SupportScreen() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed" | "limited">("idle");
  const submitted = useRef(false);
  if (!useHydrated()) return null;

  const sending = state === "sending";
  const address = email.trim();
  const invalidEmail = Boolean(address && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(address));
  const canSend = Boolean(subject.trim() && message.trim() && !invalidEmail);

  async function submit() {
    if (!canSend || submitted.current) return;
    submitted.current = true;
    setState("sending");
    Keyboard.dismiss();
    try {
      const response = await fetch(`${API_URL}/api/contact-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), message: message.trim(), email: address || undefined })
      });
      if (!response.ok) throw ApiError.fromResponse(response, "문의 전송 실패");
      setState("sent");
    } catch (error) {
      submitted.current = false;
      setState(error instanceof ApiError && error.status === 429 ? "limited" : "failed");
    }
  }

  return (
    <Screen scroll contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Button label="뒤로" leadingIcon="arrow-back" variant="ghost" style={styles.back}
        onPress={() => router.canGoBack() ? router.back() : router.replace("/settings")} />
      <ScreenHeader title="세라프 문의" description="서비스 이용 중 겪은 문제나 개선 의견을 보내 주세요." />
      {state === "sent" ? (
        <Text accessibilityLiveRegion="polite" variant="heading">문의를 접수했어요.</Text>
      ) : (
        <>
          <TextField label="제목 (필수)" value={subject} onChangeText={setSubject} maxLength={120} disabled={sending} />
          <TextField label="내용 (필수)" value={message} onChangeText={setMessage} maxLength={4000}
            multiline textAlignVertical="top" style={styles.message} disabled={sending}
            helperText="비밀번호나 인증번호 등 민감한 정보는 입력하지 마세요." />
          <TextField label="이메일 (선택)" value={email} onChangeText={setEmail} autoCapitalize="none"
            autoCorrect={false} keyboardType="email-address" disabled={sending}
            error={invalidEmail ? "이메일 주소를 확인해 주세요." : undefined} />
          <Text color="textSecondary">문의 제목과 내용, 입력한 이메일은 문의 처리를 위해 서버에 저장돼요.</Text>
          <Button label="개인정보 안내" variant="link" onPress={() => router.push("/privacy")} />
          {state === "failed" || state === "limited" ? (
            <Text color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
              {state === "limited" ? "요청이 많아요. 잠시 후 다시 시도해 주세요." : "문의 전송을 확인하지 못했어요. 입력 내용을 확인하고 다시 시도해 주세요."}
            </Text>
          ) : null}
          <Button label="문의 보내기" size="lg" disabled={!canSend || sending} loading={sending} onPress={submit} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 680, gap: spacing.md },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  message: { minHeight: 120 }
});
