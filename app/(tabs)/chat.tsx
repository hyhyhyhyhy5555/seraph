import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

import { Badge, Button, Screen, ScreenHeader, Text } from "@/components/ui";
import { ChatComposer, ChatMessageList, DeviceIntake } from "@/features/chat";
import { chatManualLabel, type ChatMessage } from "@/features/chat/types";
import { ApiError, askManualQuestion, getLibraryStats, getManualOverview, type ChatManualOption, type ManualOverview, type ManualSummary } from "@/lib/api";

const initialMessages: ChatMessage[] = [];

type Conversation = {
  linkKey?: string;
  revision?: ChatManualOption;
  session?: { id: string; token?: string };
  sessionUnavailable?: boolean;
  sending?: boolean;
  clarification?: { messageId: string; question: string; options: ChatManualOption[] };
};

type ClarificationChoice = { messageId: string; option: ChatManualOption };
type RetryTurn = { id: string; question: string; choice?: ClarificationChoice; retryAfterSeconds?: number };

type LinkedTarget = { key: string } & (
  | { status: "ready"; manual: ManualOverview; revision?: ChatManualOption }
  | { status: "missing" | "pending" | "unavailable" | "error" }
);

const linkedTargetMessage = {
  missing: "링크의 설명서 또는 판본을 찾지 못했어요.",
  pending: "이 설명서를 질문할 수 있도록 준비 중이에요.",
  unavailable: "이 설명서로는 지금 질문할 수 없어요.",
  error: "링크의 설명서를 불러오지 못했어요."
};

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ manualId?: string | string[]; revisionId?: string | string[]; modelAlias?: string | string[] }>();
  const manualId = Array.isArray(params.manualId) ? null : params.manualId?.toLowerCase() || undefined;
  const revisionId = Array.isArray(params.revisionId) ? null : params.revisionId?.toLowerCase() || undefined;
  const aliasParam = params.modelAlias;
  const modelAlias = aliasParam === undefined ? undefined : Array.isArray(aliasParam) ? null : aliasParam.trim() || null;
  const [attempt, setAttempt] = useState(0);
  const linkKey = JSON.stringify({ manualId, revisionId, modelAlias, attempt });
  const hasLink = manualId !== undefined || revisionId !== undefined || modelAlias !== undefined;
  const [linkedTarget, setLinkedTarget] = useState<LinkedTarget>();
  const currentTarget = linkedTarget?.key === linkKey ? linkedTarget : undefined;
  const readyTarget = currentTarget?.status === "ready" ? currentTarget : undefined;
  const scopeBlocked = hasLink && !readyTarget;
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [retryTurn, setRetryTurn] = useState<RetryTurn>();
  const [selectedRevision, setSelectedRevision] = useState<ChatManualOption>();
  const [chunkCount, setChunkCount] = useState<number>();
  const activeConversation = useRef<Conversation>({ linkKey });
  const messageCounter = useRef(0);

  const resetConversation = useCallback((key?: string) => {
    activeConversation.current = { linkKey: key };
    setMessages(initialMessages);
    setInput("");
    setSelectedRevision(undefined);
    setIsSending(false);
    setRetryTurn(undefined);
  }, []);

  useLayoutEffect(() => {
    setLinkedTarget(undefined);
    resetConversation(linkKey);
  }, [linkKey, resetConversation]);

  useEffect(() => {
    void getLibraryStats().then((stats) => setChunkCount(stats.embeddedChunkCount)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!hasLink) return;
    if (!manualId || revisionId === null || modelAlias === null || (modelAlias?.length ?? 0) > 160) {
      setLinkedTarget({ key: linkKey, status: "missing" });
      return;
    }

    const controller = new AbortController();
    void getManualOverview(manualId, controller.signal).then((manual) => {
      if (controller.signal.aborted) return;
      const revision = manual.revisions.find(({ id }) => id === revisionId);
      if (manual.id !== manualId || (revisionId && !revision)) {
        setLinkedTarget({ key: linkKey, status: "missing" });
        return;
      }
      const status = revision ? revision.aiStatus : manual.aiStatus;
      if (status !== "ready") {
        setLinkedTarget({ key: linkKey, status: status === "pending" ? "pending" : "unavailable" });
        return;
      }
      setLinkedTarget({
        key: linkKey,
        status: "ready",
        manual,
        revision: revision && {
          manualId: manual.id,
          revisionId: revision.id,
          title: manual.title,
          modelName: manual.modelName,
          versionLabel: revision.versionLabel,
          softwareVersion: revision.softwareVersion
        }
      });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      const missing = error instanceof ApiError && (error.status === 400 || error.status === 404);
      setLinkedTarget({ key: linkKey, status: missing ? "missing" : "error" });
    });

    return () => controller.abort();
  }, [hasLink, linkKey, manualId, modelAlias, revisionId]);

  function changeManual(manual?: ManualSummary) {
    const nextAlias = manual?.matchedModelName ?? undefined;
    if (manualId === manual?.id && revisionId === undefined && modelAlias === nextAlias) {
      if (activeConversation.current.revision) resetConversation(linkKey);
      return;
    }
    resetConversation();
    router.setParams({ manualId: manual?.id, revisionId: undefined, modelAlias: nextAlias, manualTitle: undefined, manualModel: undefined });
  }

  async function requestAnswer(question: string, choice?: ClarificationChoice, retryId?: string) {
    const conversation = activeConversation.current;
    if (!question || scopeBlocked || conversation.linkKey !== linkKey || conversation.sending || conversation.sessionUnavailable) return;
    if (retryTurn?.id !== retryId) return;
    const pending = conversation.clarification;
    if (choice && (pending?.messageId !== choice.messageId || !pending.options.includes(choice.option))) return;

    const id = retryId ?? choice?.messageId ?? `assistant-${++messageCounter.current}`;
    const revision = choice?.option ?? conversation.revision ?? readyTarget?.revision;
    conversation.sending = true;
    if (!choice && !retryId) {
      conversation.clarification = undefined;
      const userMessage: ChatMessage = { id: `user-${messageCounter.current}`, role: "user", text: question };
      setMessages((current) => [...current, userMessage]);
      setInput("");
    }
    setIsSending(true);

    try {
      const result = await askManualQuestion({
        question,
        sessionId: conversation.session?.id,
        sessionToken: conversation.session?.token,
        manualId: revision?.manualId ?? readyTarget?.manual.id,
        revisionId: revision?.revisionId,
        modelAlias: modelAlias ?? undefined
      });
      if (activeConversation.current !== conversation) return;
      setRetryTurn(undefined);
      const options = result.clarification?.options;
      const clarification = options?.length ? {
        options: typeof modelAlias === "string" ? options.map((option) => ({ ...option, modelName: modelAlias })) : options
      } : undefined;
      conversation.session ??= { id: result.sessionId, token: result.sessionToken };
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
    } catch (error) {
      if (activeConversation.current !== conversation) return;
      if (error instanceof ApiError && error.status === 429) {
        setRetryTurn({ id, question, choice, retryAfterSeconds: error.retryAfterSeconds });
        return;
      }
      setRetryTurn(undefined);
      if (conversation.session && error instanceof ApiError && error.status === 404) {
        conversation.session = undefined;
        conversation.sessionUnavailable = true;
        conversation.clarification = undefined;
        const message: ChatMessage = { id, role: "assistant", text: "이 대화를 이어갈 수 없어요. 새 대화를 시작해 주세요." };
        setMessages((current) => choice
          ? current.map((item) => item.id === id ? message : item)
          : [...current, message]);
        return;
      }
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

  const selectedManual = readyTarget?.manual;
  const displayedRevision = selectedRevision ?? readyTarget?.revision;
  const selectedAlias = selectedManual && typeof modelAlias === "string" ? modelAlias : undefined;
  const selectedModel = selectedAlias || selectedManual?.modelName || selectedManual?.title;
  const scopeLabel = displayedRevision ? chatManualLabel({
    ...displayedRevision,
    modelName: selectedAlias ?? displayedRevision.modelName
  }) : selectedModel;
  const latestMessage = messages.at(-1);
  const canRequestManual = !hasLink && !displayedRevision && !isSending && !retryTurn &&
    latestMessage?.answerStatus === "insufficient_evidence" && !latestMessage.clarification;

  return (
    <KeyboardAvoidingView behavior={Platform.select({ ios: "padding", android: "height" })} style={styles.keyboard}>
      <Screen>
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
              onPress={() => resetConversation(linkKey)}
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
        {scopeBlocked ? (
          <View style={styles.status}>
            <Text accessibilityLiveRegion="polite" color="textSecondary">
              {currentTarget && currentTarget.status !== "ready" ? linkedTargetMessage[currentTarget.status] : "질문할 설명서를 확인 중이에요."}
            </Text>
            <View style={styles.statusActions}>
              {currentTarget?.status === "error" || currentTarget?.status === "pending" ? (
                <Button label="다시 시도" size="sm" variant="secondary" onPress={() => setAttempt((current) => current + 1)} />
              ) : null}
              <Button label="설명서 선택 해제" size="sm" variant="ghost" onPress={() => changeManual(undefined)} />
            </View>
          </View>
        ) : null}
        <ChatMessageList
          header={messages.length === 0 && !scopeBlocked ? (
            <DeviceIntake
              selectedManual={selectedManual}
              onManualSelect={changeManual}
              onIssueSelect={(issue) => setInput(`${selectedModel || "이 기기"}에서 ${issue}`)}
            />
          ) : undefined}
          messages={messages}
          isSending={isSending}
          onClarificationSelect={retryTurn ? undefined : chooseManualOption}
          onRequestManual={canRequestManual ? () => router.push({ pathname: "/manual-request", params: { returnTo: "chat" } }) : undefined}
        />
        {retryTurn ? (
          <View style={styles.status}>
            <Text accessibilityLiveRegion="polite" accessibilityRole="alert" color="textSecondary">
              {retryTurn.retryAfterSeconds
                ? `질문 요청이 많아요. 약 ${retryTurn.retryAfterSeconds}초 후 다시 시도해 주세요.`
                : "질문 요청이 많아요. 잠시 후 다시 시도해 주세요."}
            </Text>
            <View style={styles.statusActions}>
              <Button
                label={retryTurn.choice ? "선택한 판본으로 다시 시도" : "다시 시도"}
                size="sm"
                variant="secondary"
                disabled={isSending}
                onPress={() => void requestAnswer(retryTurn.question, retryTurn.choice, retryTurn.id)}
              />
            </View>
          </View>
        ) : null}
        {!scopeBlocked && !activeConversation.current.sessionUnavailable && !retryTurn ? (
          <ChatComposer
            value={input}
            disabled={isSending}
            onChangeText={setInput}
            onSend={() => void requestAnswer(input.trim())}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1
  },
  newConversationLabel: { minWidth: 56, textAlign: "center" },
  status: { gap: 8 },
  statusActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  contextRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  scopeButton: { maxWidth: "100%" }
});
