import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

import { Badge, Button, Screen, ScreenHeader, Text } from "@/components/ui";
import { ChatComposer, ChatMessageList, DeviceIntake } from "@/features/chat";
import { chatManualLabel, type ChatMessage } from "@/features/chat/types";
import { askManualQuestion, getLibraryStats, type ChatManualOption, type ManualSummary } from "@/lib/api";

const initialMessages: ChatMessage[] = [];

type Conversation = {
  manualId?: string;
  revision?: ChatManualOption;
  sessionId?: string;
  sending?: boolean;
  clarification?: { messageId: string; question: string; options: ChatManualOption[] };
};

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ manualId?: string; manualTitle?: string; manualModel?: string }>();
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [selectedManual, setSelectedManual] = useState<ManualSummary>();
  const [selectedRevision, setSelectedRevision] = useState<ChatManualOption>();
  const [chunkCount, setChunkCount] = useState<number>();
  const activeConversation = useRef<Conversation>({});
  const messageCounter = useRef(0);

  const resetConversation = useCallback((manualId?: string) => {
    activeConversation.current = { manualId };
    setMessages(initialMessages);
    setInput("");
    setSelectedRevision(undefined);
    setIsSending(false);
  }, []);

  const selectManual = useCallback((manual?: ManualSummary) => {
    if (activeConversation.current.manualId !== manual?.id || activeConversation.current.revision) {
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

  async function requestAnswer(question: string, choice?: { messageId: string; option: ChatManualOption }) {
    const conversation = activeConversation.current;
    if (!question || conversation.sending) return;
    const pending = conversation.clarification;
    if (choice && (pending?.messageId !== choice.messageId || !pending.options.includes(choice.option))) return;

    const id = choice?.messageId ?? `assistant-${++messageCounter.current}`;
    const revision = choice?.option ?? conversation.revision;
    conversation.sending = true;
    if (!choice) {
      conversation.clarification = undefined;
      const userMessage: ChatMessage = { id: `user-${messageCounter.current}`, role: "user", text: question };
      setMessages((current) => [...current, userMessage]);
      setInput("");
    }
    setIsSending(true);

    try {
      const result = await askManualQuestion({
        question,
        sessionId: conversation.sessionId,
        manualId: revision?.manualId ?? conversation.manualId,
        revisionId: revision?.revisionId
      });
      if (activeConversation.current !== conversation) return;
      const clarification = result.clarification?.options.length ? result.clarification : undefined;
      conversation.sessionId = result.sessionId;
      conversation.clarification = clarification && { messageId: id, question, options: clarification.options };
      if (choice && !clarification) {
        conversation.revision = choice.option;
        setSelectedRevision(choice.option);
      }

      const message: ChatMessage = {
        id,
        role: "assistant",
        text: result.answer,
        answerStatus: result.answerStatus,
        citations: result.citations,
        clarification
      };
      setMessages((current) => choice
        ? current.map((item) => item.id === id ? message : item)
        : [...current, message]);
    } catch {
      if (activeConversation.current !== conversation) return;
      setMessages((current) => choice
        ? current.map((item) => item.id === id ? { ...item, clarificationFailed: true } : item)
        : [...current, {
          id,
          role: "assistant",
          text: "답변을 불러오지 못했어요. 잠시 후 다시 질문해 주세요."
        }]);
    } finally {
      conversation.sending = false;
      if (activeConversation.current === conversation) setIsSending(false);
    }
  }

  function chooseManualOption(messageId: string, option: ChatManualOption) {
    const question = activeConversation.current.clarification?.question;
    if (question) void requestAnswer(question, { messageId, option });
  }

  const scopeLabel = selectedRevision ? chatManualLabel(selectedRevision) : selectedManual?.modelName || selectedManual?.title;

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
              labelStyle={styles.newConversationLabel}
              accessibilityHint="현재 대화를 비우고 새로 시작합니다."
              variant="secondary"
              size="sm"
              onPress={() => resetConversation(activeConversation.current.manualId)}
            />
          ) : chunkCount ? (
            <Badge label={`${chunkCount.toLocaleString()}개 청크 연결됨`} tone="success" />
          ) : undefined}
        />
        {scopeLabel ? (
          <View style={styles.contextRow}>
            <Text variant="caption" color="textSecondary">질문 대상</Text>
            <Button
              label={scopeLabel}
              accessibilityLabel={`${scopeLabel} 질문 대상 해제`}
              variant="secondary"
              size="sm"
              trailingIcon="close"
              onPress={() => changeManual(undefined)}
              style={styles.scopeButton}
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
        <ChatMessageList messages={messages} isSending={isSending} onClarificationSelect={chooseManualOption} />
        <ChatComposer
          value={input}
          disabled={isSending}
          onChangeText={setInput}
          onSend={() => void requestAnswer(input.trim())}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1
  },
  newConversationLabel: { minWidth: 56, textAlign: "center" },
  contextRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  scopeButton: { maxWidth: "100%" }
});
