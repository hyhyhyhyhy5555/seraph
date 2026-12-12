import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

import { Badge, Button, Screen, ScreenHeader, Text } from "@/components/ui";
import { ChatComposer, ChatMessageList, DeviceIntake, type ChatMessage } from "@/features/chat";
import { askManualQuestion, getLibraryStats, type ManualSummary } from "@/lib/api";

const initialMessages: ChatMessage[] = [];

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ manualId?: string; manualTitle?: string; manualModel?: string }>();
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [isSending, setIsSending] = useState(false);
  const [selectedManual, setSelectedManual] = useState<ManualSummary>();
  const [chunkCount, setChunkCount] = useState<number>();
  const activeConversation = useRef<{ manualId?: string }>({});

  const resetConversation = useCallback((manualId?: string) => {
    activeConversation.current = { manualId };
    setMessages(initialMessages);
    setInput("");
    setSessionId(undefined);
    setIsSending(false);
  }, []);

  const selectManual = useCallback((manual?: ManualSummary) => {
    if (activeConversation.current.manualId !== manual?.id) {
      resetConversation(manual?.id);
    }
    setSelectedManual(manual);
  }, [resetConversation]);

  useEffect(() => {
    void getLibraryStats().then((stats) => setChunkCount(stats.embeddedChunkCount)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!params.manualId || !params.manualTitle || activeConversation.current.manualId === params.manualId) return;
    selectManual({
      id: params.manualId,
      title: params.manualTitle,
      modelName: params.manualModel || null,
      category: { id: "", name: "", slugPath: "" },
      manufacturer: null
    });
  }, [params.manualId, params.manualModel, params.manualTitle, selectManual]);

  function changeManual(manual?: ManualSummary) {
    selectManual(manual);
    if (params.manualId !== manual?.id) {
      router.setParams({
        manualId: manual?.id ?? "",
        manualTitle: manual?.title ?? "",
        manualModel: manual?.modelName ?? ""
      });
    }
  }

  async function sendMessage() {
    const text = input.trim();

    if (!text || isSending) {
      return;
    }

    const timestamp = Date.now();
    const conversation = activeConversation.current;
    setMessages((current) => [
      ...current,
      { id: `user-${timestamp}`, role: "user", text }
    ]);
    setInput("");
    setIsSending(true);

    try {
      const result = await askManualQuestion({ question: text, sessionId, manualId: conversation.manualId });
      if (activeConversation.current !== conversation) return;
      setSessionId(result.sessionId);
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${timestamp}`,
          role: "assistant",
          text: result.answer,
          answerStatus: result.answerStatus,
          citations: result.citations
        }
      ]);
    } catch {
      if (activeConversation.current !== conversation) return;
      setMessages((current) => [
        ...current,
        {
          id: `assistant-error-${timestamp}`,
          role: "assistant",
          text: "답변을 불러오지 못했어요. 잠시 후 다시 질문해 주세요."
        }
      ]);
    } finally {
      if (activeConversation.current === conversation) setIsSending(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: "padding", default: undefined })}
        style={styles.keyboard}
      >
        <ScreenHeader
          eyebrow="GROUNDED ASSISTANT"
          title="답보다 근거가 먼저입니다."
          description="등록된 매뉴얼 조각을 검색하고, 답변마다 확인할 수 있는 출처를 붙입니다."
          icon="sparkles-outline"
          action={messages.length > 0 ? (
            <Button
              label="새 대화"
              accessibilityHint="현재 대화를 비우고 새로 시작합니다."
              variant="secondary"
              size="sm"
              onPress={() => resetConversation(activeConversation.current.manualId)}
            />
          ) : chunkCount ? (
            <Badge label={`${chunkCount.toLocaleString()}개 청크 연결됨`} tone="success" />
          ) : undefined}
        />
        {selectedManual ? (
          <View style={styles.contextRow}>
            <Text variant="caption" color="textSecondary">질문 대상</Text>
            <Button
              label={selectedManual.modelName || selectedManual.title}
              accessibilityLabel={`${selectedManual.modelName || selectedManual.title} 질문 대상 해제`}
              variant="secondary"
              size="sm"
              trailingIcon="close"
              onPress={() => changeManual(undefined)}
            />
          </View>
        ) : null}
        {messages.length === 0 ? (
          <DeviceIntake
            selectedManual={selectedManual}
            onManualSelect={changeManual}
            onIssueSelect={(issue) => setInput(`${selectedManual?.modelName ?? selectedManual?.title ?? "이 기기"}에서 ${issue}`)}
          />
        ) : null}
        <ChatMessageList messages={messages} isSending={isSending} />
        <ChatComposer
          value={input}
          disabled={isSending}
          onChangeText={setInput}
          onSend={() => void sendMessage()}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1
  },
  starters: {
    gap: 8,
    marginBottom: 12
  },
  starterButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  contextRow: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 8 }
});
