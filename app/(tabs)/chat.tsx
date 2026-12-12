import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

import { Button, Icon, Screen, Text } from "@/components/ui";
import { ChatComposer, ChatMessageList, DeviceIntake } from "@/features/chat";
import { chatManualLabel, type ChatMessage } from "@/features/chat/types";
import { ApiError, askManualQuestion, getManualOverview, type ChatManualOption, type ManualOverview, type ManualSummary } from "@/lib/api";
import { spacing } from "@/theme/tokens";
import { useHydrated } from "@/theme/responsive";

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
  const hasLink = useHydrated() && (manualId !== undefined || revisionId !== undefined || modelAlias !== undefined);
  const [linkedTarget, setLinkedTarget] = useState<LinkedTarget>();
  const currentTarget = linkedTarget?.key === linkKey ? linkedTarget : undefined;
  const readyTarget = currentTarget?.status === "ready" ? currentTarget : undefined;
  const scopeBlocked = hasLink && !readyTarget;
  const [messages, setMessages] = useState(initialMessages);
  const [short, setShort] = useState(false);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [retryTurn, setRetryTurn] = useState<RetryTurn>();
  const [selectedRevision, setSelectedRevision] = useState<ChatManualOption>();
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

  const scrollControls = short || (scopeLabel?.length ?? 0) > 48;
  const controls = (
    <>
      <View style={styles.header}>
        <View style={styles.title}>
          <Icon name="sparkles" color="ai" size={22} />
          <Text accessibilityRole="header" variant="title">AI에게 질문</Text>
        </View>
        {messages.length > 0 ? (
          <Button
            label="새 대화"
            leadingIcon="add-outline"
            accessibilityHint="현재 대화를 비우고 새로 시작합니다."
            variant="secondary"
            size="sm"
            onPress={() => resetConversation(linkKey)}
          />
        ) : null}
      </View>
      {scopeLabel ? (
        <View style={styles.contextRow}>
          <Button
            label={scopeLabel}
            leadingIcon="book-outline"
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
    </>
  );
  const retry = retryTurn ? (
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
  ) : null;
  const showIntake = messages.length === 0 && !scopeBlocked;

  return (
    <KeyboardAvoidingView behavior={Platform.select({ ios: "padding", android: "height" })} style={styles.keyboard}>
      <Screen hasBottomTab contentContainerStyle={styles.conversation}>
        <View
          style={styles.body}
          onLayout={({ nativeEvent }) => setShort(nativeEvent.layout.height < 420)}
        >
          {!scrollControls ? controls : null}
          <ChatMessageList
            header={scrollControls || showIntake ? (
              <>
                {scrollControls ? controls : null}
                {showIntake ? (
                  <DeviceIntake
                    short={short}
                    selectedManual={selectedManual}
                    onManualSelect={changeManual}
                    onIssueSelect={(issue) => setInput(`${selectedModel || "이 기기"}에서 ${issue}`)}
                  />
                ) : null}
              </>
            ) : undefined}
            footer={short ? retry : null}
            messages={messages}
            isSending={isSending}
            onClarificationSelect={retryTurn ? undefined : chooseManualOption}
            onRequestManual={canRequestManual ? () => router.push({ pathname: "/manual-request", params: { returnTo: "chat" } }) : undefined}
          />
          {!short ? retry : null}
          {!scopeBlocked && !activeConversation.current.sessionUnavailable && !retryTurn ? (
            <ChatComposer
              short={short}
              value={input}
              disabled={isSending}
              onChangeText={setInput}
              onSend={() => void requestAnswer(input.trim())}
            />
          ) : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1
  },
  conversation: { maxWidth: 840, paddingTop: spacing.xs, paddingBottom: spacing.xs },
  body: { flex: 1, minHeight: 0 },
  header: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", minHeight: 44, marginBottom: spacing.xs },
  title: { alignItems: "center", flexDirection: "row", gap: spacing.xs },
  status: { gap: spacing.sm, paddingVertical: spacing.md },
  statusActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  contextRow: { alignItems: "flex-start", marginBottom: spacing.xs },
  scopeButton: { maxWidth: "100%" }
});
