import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { Button, Card, Screen, ScreenHeader, Text, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { readRequestReceipt, requestReceipts, type RequestReceipt } from "@/lib/requestReceipts";
import { useHydrated } from "@/theme/responsive";
import { spacing } from "@/theme/tokens";

const contacts = requestReceipts("contact", readRequestReceipt);
const date = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "medium" });

export default function SupportScreen() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed" | "limited">("idle");
  const [receipt, setReceipt] = useState<RequestReceipt | null | undefined>(undefined);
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
      const response = await fetch(contacts.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), message: message.trim(), email: address || undefined })
      });
      if (!response.ok) throw ApiError.fromResponse(response, "문의 전송 실패");
      const payload = await response.json().catch(() => null);
      const saved = readRequestReceipt(payload?.data);
      if (saved) await contacts.save(saved).catch(() => undefined);
      setReceipt(saved);
      setSubject("");
      setMessage("");
      setEmail("");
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
        <>
          <Text accessibilityLiveRegion="polite" variant="heading">문의를 접수했어요.</Text>
          {receipt === null ? <Text>접수 정보를 확인하지 못했어요. 삭제가 필요하면 접수 시각을 알려 주세요.</Text> : null}
        </>
      ) : (
        <>
          <TextField label="제목 (필수)" value={subject} onChangeText={setSubject} maxLength={120} disabled={sending} />
          <TextField label="내용 (필수)" value={message} onChangeText={setMessage} maxLength={4000}
            multiline textAlignVertical="top" style={styles.message} disabled={sending}
            helperText="비밀번호나 인증번호 등 민감한 정보는 입력하지 마세요." />
          <TextField label="이메일 (선택)" value={email} onChangeText={setEmail} autoCapitalize="none"
            autoCorrect={false} keyboardType="email-address" disabled={sending}
            error={invalidEmail ? "이메일 주소를 확인해 주세요." : undefined} />
          <Text color="textSecondary">문의 제목과 내용, 입력한 이메일은 서버에 저장돼요. 이 기기에 접수 정보를 저장해 문의를 삭제할 수 있어요.</Text>
          <Button label="개인정보 안내" variant="link" onPress={() => router.push("/privacy")} />
          {state === "failed" || state === "limited" ? (
            <Text color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
              {state === "limited" ? "요청이 많아요. 잠시 후 다시 시도해 주세요." : "문의 전송을 확인하지 못했어요. 입력 내용을 확인하고 다시 시도해 주세요."}
            </Text>
          ) : null}
          <Button label="문의 보내기" size="lg" disabled={!canSend || sending} loading={sending} onPress={submit} />
        </>
      )}
      <ContactHistory latest={receipt} onRemoved={(id) => { if (id === receipt?.id) setReceipt(undefined); }} />
    </Screen>
  );
}

function ContactHistory({ latest, onRemoved }: { latest?: RequestReceipt | null; onRemoved: (id: string) => void }) {
  const [history, setHistory] = useState<RequestReceipt[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState(false);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    void contacts.list().then((items) => {
      if (!active) return;
      setFailed(false);
      const unsaved = latest && !items.some(({ id }) => id === latest.id);
      setMissing(Boolean(unsaved));
      setHistory(unsaved ? [latest, ...items] : items);
    }, () => {
      if (!active) return;
      setFailed(true);
      if (latest) setHistory([latest]);
    });
    return () => { active = false; };
  }, [latest, attempt]);

  function removeFromHistory(id: string) {
    onRemoved(id);
    setHistory((items) => items.filter((item) => item.id !== id));
    setRemoved(true);
    if (id === latest?.id) setMissing(false);
  }

  return (
    <View style={styles.history}>
      {removed ? <Text accessibilityLiveRegion="polite">문의를 삭제했어요.</Text> : null}
      {failed ? <Button label="접수 내역 다시 불러오기" variant="secondary" onPress={() => setAttempt(attempt + 1)} /> : null}
      {missing ? <Text color="danger">기기에 접수 정보를 저장하지 못했어요. 이 화면을 닫기 전에 삭제할 수 있어요.</Text> : null}
      {history.length ? <Text variant="heading">이 기기에서 보낸 문의</Text> : null}
      {history.map((item) => <ContactEntry key={item.id} receipt={item} onRemoved={removeFromHistory} />)}
    </View>
  );
}

function ContactEntry({ receipt, onRemoved }: { receipt: RequestReceipt; onRemoved: (id: string) => void }) {
  const [state, setState] = useState<"idle" | "confirm" | "deleting" | "failed" | "localFailed">("idle");
  const deleting = useRef(false);
  const timestamp = date.format(new Date(receipt.createdAt));

  async function remove() {
    if (deleting.current) return;
    deleting.current = true;
    setState("deleting");
    let serverDeleted = state === "localFailed";
    try {
      if (!serverDeleted) await contacts.deleteRemote(receipt);
      serverDeleted = true;
      await contacts.remove(receipt);
      onRemoved(receipt.id);
    } catch {
      setState(serverDeleted ? "localFailed" : "failed");
    } finally {
      deleting.current = false;
    }
  }

  return (
    <Card style={styles.history}>
      <Text>{timestamp}</Text>
      {state === "idle" ? (
        <Button label="문의 삭제" accessibilityLabel={`${timestamp} 문의 삭제`} variant="secondary" onPress={() => setState("confirm")} />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">
            {state === "localFailed" ? "서버에서 삭제했어요. 기기의 접수 정보 삭제를 다시 시도해 주세요."
              : state === "failed" ? "삭제를 확인하지 못했어요. 다시 시도해 주세요."
              : "서버의 문의와 기기의 접수 정보를 삭제할까요?"}
          </Text>
          <Button label={state === "localFailed" ? "접수 정보 삭제" : "삭제 확인"} loading={state === "deleting"} disabled={state === "deleting"} onPress={remove} />
          {state === "confirm" || state === "failed" ? <Button label="취소" variant="ghost" onPress={() => setState("idle")} /> : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { maxWidth: 680, gap: spacing.md },
  history: { gap: spacing.sm },
  back: { alignSelf: "flex-start", paddingHorizontal: 0 },
  message: { minHeight: 120 }
});
