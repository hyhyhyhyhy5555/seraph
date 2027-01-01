import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

import { Button, Chip, Icon, Screen, Text } from "@/components/ui";
import { ChatComposer, ChatMessageList, DeviceIntake, type ProductFilter } from "@/features/chat";
import { requiresProductChoice } from "@/features/chat/productScope";
import { chatManualLabel, type ChatMessage } from "@/features/chat/types";
import { ApiError, askManualQuestion, deleteChatSession, getChatProcessing, getManualOverview, parseManualModelAlias, reportChatAnswer, type ChatManualOption, type ManualOverview, type ManualOverviewRevision, type ManualSummary } from "@/lib/api";
import { editionChoicesFor, editionLabel } from "@/lib/manualEdition";
import { manualRequestParams } from "@/lib/manualRequests";
import { clearRecentManuals, listRecentManuals, rememberRecentManual, type RecentManual } from "@/lib/recentManuals";
import { spacing } from "@/theme/tokens";
import { useHydrated } from "@/theme/responsive";

const initialMessages: ChatMessage[] = [];

type Conversation = {
  linkKey?: string;
  edition?: ChatManualOption;
  topicDraft?: string;
  revision?: ChatManualOption;
  session?: { id: string; token?: string };
  sessionUnavailable?: boolean;
  hasQuestion?: boolean;
  sending?: boolean;
  modelAlias?: string;
  clarification?: { messageId: string; question: string; options: ChatManualOption[] };
  citedEdition?: { messageId: string; manualId: string; revisionId: string; modelAlias?: string };
  editionCheck?: AbortController;
  continuedEditionLabel?: string;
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

function manualOption(manual: ManualOverview, revision: ManualOverviewRevision): ChatManualOption {
  return {
    manualId: manual.id,
    revisionId: revision.id,
    title: manual.title,
    modelName: manual.modelName,
    versionLabel: revision.versionLabel,
    softwareVersion: revision.softwareVersion
  };
}

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ manualId?: string | string[]; revisionId?: string | string[]; modelAlias?: string | string[] }>();
  const manualId = Array.isArray(params.manualId) ? null : params.manualId?.toLowerCase() || undefined;
  const revisionId = Array.isArray(params.revisionId) ? null : params.revisionId?.toLowerCase() || undefined;
  const modelAlias = parseManualModelAlias(params.modelAlias);
  const [attempt, setAttempt] = useState(0);
  const linkKey = JSON.stringify({ manualId, revisionId, modelAlias, attempt });
  const hasLink = useHydrated() && (manualId !== undefined || revisionId !== undefined || modelAlias !== undefined);
  const [linkedTarget, setLinkedTarget] = useState<LinkedTarget>();
  const currentTarget = linkedTarget?.key === linkKey ? linkedTarget : undefined;
  const readyTarget = currentTarget?.status === "ready" ? currentTarget : undefined;
  const selectedAlias = modelAlias ? readyTarget?.manual.matchedModelName ?? undefined : undefined;
  const scopeBlocked = hasLink && !readyTarget;
  const [messages, setMessages] = useState(initialMessages);
  const [short, setShort] = useState(false);
  const [input, setInput] = useState("");
  const [filter, setFilter] = useState<ProductFilter>({ query: "", offset: 0 });
  const needsProduct = !hasLink && requiresProductChoice(filter.category);
  const pendingDraft = useRef<{ manualId: string; text: string } | undefined>(undefined);
  const [isSending, setIsSending] = useState(false);
  const [externalAiAvailable, setExternalAiAvailable] = useState(false);
  const [externalAiConsent, setExternalAiConsent] = useState(false);
  const [dialog, setDialog] = useState<"restart" | "confirm" | "deleting" | "failed">();
  const [deleted, setDeleted] = useState(false);
  const [retryTurn, setRetryTurn] = useState<RetryTurn>();
  const [selectedRevision, setSelectedRevision] = useState<ChatManualOption>();
  const [editionsOpen, setEditionsOpen] = useState(false);
  const [recentManuals, setRecentManuals] = useState<RecentManual[]>([]);
  const [recentManualError, setRecentManualError] = useState<string>();
  const [editionCheck, setEditionCheck] = useState<"checking" | "unavailable" | "error">();
  const activeConversation = useRef<Conversation>({ linkKey });
  const messageCounter = useRef(0);

  const resetConversation = useCallback((key?: string, edition?: ChatManualOption) => {
    activeConversation.current.editionCheck?.abort();
    activeConversation.current = { linkKey: key, edition };
    setMessages(initialMessages);
    setFilter({ query: "", offset: 0 });
    setInput("");
    setSelectedRevision(edition);
    setEditionsOpen(false);
    setIsSending(false);
    setExternalAiConsent(false);
    setDialog(undefined);
    setDeleted(false);
    setRetryTurn(undefined);
    setEditionCheck(undefined);
  }, []);

  useLayoutEffect(() => {
    setLinkedTarget(undefined);
    resetConversation(linkKey);
    const draft = pendingDraft.current;
    pendingDraft.current = undefined;
    if (draft && draft.manualId === manualId) setInput(draft.text);
    return () => activeConversation.current.editionCheck?.abort();
  }, [linkKey, manualId, resetConversation]);

  useEffect(() => {
    const controller = new AbortController();
    void getChatProcessing(controller.signal).then(({ externalAi }) => {
      if (!controller.signal.aborted) setExternalAiAvailable(externalAi === true);
    }).catch(() => {
      if (!controller.signal.aborted) setExternalAiAvailable(false);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    void listRecentManuals().then((manuals) => {
      if (active) setRecentManuals(manuals);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hasLink) return;
    if (!manualId || revisionId === null || modelAlias === null) {
      setLinkedTarget({ key: linkKey, status: "missing" });
      return;
    }

    const controller = new AbortController();
    void getManualOverview(manualId, controller.signal, modelAlias).then((manual) => {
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
        revision: revision && manualOption(manual, revision)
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
      if (activeConversation.current.revision || activeConversation.current.edition) resetConversation(linkKey);
      return;
    }
    if (manual && !hasLink && !activeConversation.current.hasQuestion && input) {
      pendingDraft.current = { manualId: manual.id, text: input };
    }
    resetConversation();
    router.setParams({ manualId: manual?.id, revisionId: undefined, modelAlias: nextAlias, manualTitle: undefined, manualModel: undefined });
  }

  function openRecentManual(manual: RecentManual) {
    setRecentManualError(undefined);
    resetConversation();
    router.setParams({ manualId: manual.manualId, revisionId: manual.revisionId, modelAlias: manual.modelAlias, manualTitle: undefined, manualModel: undefined });
  }

  async function clearRecentHistory() {
    try {
      await clearRecentManuals();
      setRecentManuals([]);
      setRecentManualError(undefined);
    } catch {
      setRecentManualError("기록을 지우지 못했어요. 다시 시도해 주세요.");
    }
  }

  function startNewConversation() {
    resetConversation(linkKey, activeConversation.current.edition);
  }

  async function removeConversation() {
    const conversation = activeConversation.current;
    const session = conversation.session;
    if (!session?.token || conversation.sending || conversation.editionCheck || (dialog !== "confirm" && dialog !== "failed")) return;
    conversation.sending = true;
    setDialog("deleting");
    try {
      await deleteChatSession(session.id, session.token);
      if (activeConversation.current !== conversation) return;
      resetConversation(linkKey, conversation.edition);
      setDeleted(true);
    } catch {
      if (activeConversation.current === conversation) setDialog("failed");
    } finally {
      conversation.sending = false;
    }
  }

  async function requestAnswer(question: string, choice?: ClarificationChoice, retryId?: string) {
    const conversation = activeConversation.current;
    if (needsProduct) return;
    if (!question || dialog || scopeBlocked || conversation.linkKey !== linkKey || conversation.sending || conversation.sessionUnavailable || conversation.editionCheck) return;
    if (retryTurn?.id !== retryId) return;
    const pending = conversation.clarification;
    if (choice && (pending?.messageId !== choice.messageId || !pending.options.includes(choice.option))) return;

    const id = retryId ?? choice?.messageId ?? `assistant-${++messageCounter.current}`;
    const revision = choice?.option ?? conversation.revision ?? conversation.edition ?? readyTarget?.revision;
    const requestedManualId = revision?.manualId ?? readyTarget?.manual.id;
    const requestedAlias = requestedManualId ? conversation.modelAlias ?? selectedAlias : undefined;
    conversation.citedEdition = undefined;
    setEditionCheck(undefined);
    conversation.sending = true;
    setDeleted(false);
    if (!choice && !retryId) {
      if (Platform.OS !== "web") Keyboard.dismiss();
      conversation.hasQuestion = true;
      conversation.clarification = undefined;
      const userMessage: ChatMessage = { id: `user-${messageCounter.current}`, role: "user", text: question };
      setMessages((current) => [...current, userMessage]);
      setInput("");
    }
    setIsSending(true);

    try {
      const result = await askManualQuestion({
        question,
        categoryId: requestedManualId ? undefined : filter.category?.id,
        externalAiConsent: externalAiAvailable && externalAiConsent ? true : undefined,
        sessionId: conversation.session?.id,
        sessionToken: conversation.session?.token,
        manualId: requestedManualId,
        revisionId: revision?.revisionId,
        modelAlias: requestedAlias
      });
      if (activeConversation.current !== conversation) return;
      setRetryTurn(undefined);
      const options = result.clarification?.options;
      const clarification = options?.length ? {
        options: requestedAlias ? options.map((option) => ({ ...option, modelName: requestedAlias })) : options
      } : undefined;
      conversation.session ??= { id: result.sessionId, token: result.sessionToken };
      conversation.clarification = clarification && { messageId: id, question, options: clarification.options };
      if (choice && !clarification) {
        conversation.revision = choice.option;
        setSelectedRevision(choice.option);
      }

      const [citation] = result.citations;
      let resolvedModelAlias: string | undefined;
      if (result.answerStatus === "answered" && !result.isComparison && !clarification && citation?.revisionId &&
        (!requestedManualId || citation.manualId === requestedManualId) &&
        (!revision || citation.revisionId === revision.revisionId) &&
        result.citations.every((item) => item.manualId === citation.manualId && item.revisionId === citation.revisionId)) {
        const resolvedAlias = parseManualModelAlias(result.resolvedModelAlias) ?? requestedAlias;
        resolvedModelAlias = resolvedAlias;
        if (requestedManualId && resolvedAlias) conversation.modelAlias = resolvedAlias;
        if (!revision) {
          conversation.citedEdition = { messageId: id, manualId: citation.manualId, revisionId: citation.revisionId, modelAlias: resolvedAlias };
        }
        const edition = editionChoices.length > 1 && readyTarget?.manual.id === citation.manualId
          ? editionChoices.find(({ revision: item }) => item.id === citation.revisionId)
          : undefined;
        const recent: RecentManual = {
          manualId: citation.manualId,
          revisionId: citation.revisionId,
          modelAlias: resolvedAlias,
          label: edition ? `${resolvedAlias ?? citation.modelName ?? citation.title} · ${edition.label}` : chatManualLabel({
            manualId: citation.manualId,
            revisionId: citation.revisionId,
            title: citation.title,
            modelName: resolvedAlias ?? citation.modelName,
            versionLabel: citation.versionLabel ?? null,
            softwareVersion: citation.softwareVersion ?? null
          })
        };
        void rememberRecentManual(recent).then(setRecentManuals).catch(() => {});
      }

      const message: ChatMessage = {
        id,
        role: "assistant",
        text: result.answer,
        answerStatus: result.answerStatus,
        citations: result.citations,
        resolvedModelAlias,
        clarification,
        ...(conversation.session.token && conversation.session.id === result.sessionId && result.assistantMessageId &&
          /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(result.assistantMessageId)
          ? { serverMessageId: result.assistantMessageId }
          : {})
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

  async function continueWithCitedEdition(messageId: string) {
    const conversation = activeConversation.current;
    const target = conversation.citedEdition;
    if (!target || target.messageId !== messageId || conversation.linkKey !== linkKey || scopeBlocked ||
      conversation.sending || conversation.sessionUnavailable || conversation.editionCheck) return;

    const controller = new AbortController();
    conversation.editionCheck = controller;
    setEditionCheck("checking");
    try {
      const manual = await getManualOverview(target.manualId, controller.signal, target.modelAlias);
      if (controller.signal.aborted || activeConversation.current !== conversation) return;
      const revision = manual.revisions.find(({ id }) => id === target.revisionId);
      if (manual.id !== target.manualId || manual.aiStatus !== "ready" || revision?.aiStatus !== "ready") {
        setEditionCheck("unavailable");
        return;
      }

      const confirmedAlias = target.modelAlias ? parseManualModelAlias(manual.matchedModelName ?? undefined) : undefined;
      if (target.modelAlias && !confirmedAlias) {
        setEditionCheck("unavailable");
        return;
      }
      const option = { ...manualOption(manual, revision), modelName: confirmedAlias ?? null };
      conversation.revision = option;
      conversation.modelAlias = confirmedAlias ?? undefined;
      conversation.continuedEditionLabel = editionLabel(revision);
      conversation.citedEdition = undefined;
      setSelectedRevision(option);
      setEditionCheck(undefined);
    } catch (error) {
      if (controller.signal.aborted || activeConversation.current !== conversation) return;
      const unavailable = error instanceof ApiError && (error.status === 400 || error.status === 404);
      setEditionCheck(unavailable ? "unavailable" : "error");
    } finally {
      if (conversation.editionCheck === controller) conversation.editionCheck = undefined;
    }
  }

  const selectedManual = readyTarget?.manual;
  const displayedRevision = selectedRevision ?? readyTarget?.revision;
  const activeAlias = activeConversation.current.modelAlias ?? selectedAlias;
  const selectedModel = activeAlias || selectedManual?.modelName || selectedManual?.title;
  const readyEditions = selectedManual?.revisions.filter((revision) => revision.aiStatus === "ready") ?? [];
  const topicEdition = displayedRevision
    ? readyEditions.find((revision) => revision.id === displayedRevision.revisionId)
    : readyEditions.length === 1 ? readyEditions[0] : undefined;
  const editionChoices = editionChoicesFor(readyEditions);
  const selectedEditionId = activeConversation.current.edition?.revisionId;
  const displayedEdition = selectedEditionId && displayedRevision?.revisionId === selectedEditionId
    ? editionChoices.find(({ revision }) => revision.id === selectedEditionId) : undefined;
  const continuedLabel = activeConversation.current.continuedEditionLabel;
  const scopeLabel = continuedLabel && displayedRevision ? `${activeAlias ?? displayedRevision.title} · ${continuedLabel}` : displayedEdition ? `${selectedModel} · ${displayedEdition.label}` : displayedRevision ? chatManualLabel({
    ...displayedRevision,
    modelName: activeAlias ?? displayedRevision.modelName
  }) : selectedModel ?? (messages.length ? filter.category?.name : undefined);
  const canChooseEdition = revisionId === undefined && editionChoices.length > 1 && messages.length === 0;

  function selectEdition(revision?: ManualOverviewRevision) {
    const conversation = activeConversation.current;
    if (!canChooseEdition || !selectedManual || conversation.linkKey !== linkKey || conversation.hasQuestion) return;
    const edition = revision && manualOption(selectedManual, revision);
    if (edition?.revisionId !== conversation.edition?.revisionId && conversation.topicDraft === input) {
      setInput("");
      conversation.topicDraft = undefined;
    }
    conversation.edition = edition;
    setSelectedRevision(edition);
  }

  const latestMessage = messages.at(-1);
  const citedEdition = activeConversation.current.citedEdition;
  const editionAction = citedEdition && latestMessage?.id === citedEdition.messageId && !isSending && !scopeBlocked && !retryTurn ? {
    onPress: () => void continueWithCitedEdition(citedEdition.messageId),
    loading: editionCheck === "checking",
    error: editionCheck === "unavailable" ? "이 판본으로는 지금 질문할 수 없어요. 다시 확인하거나 새 질문을 입력해 주세요."
      : editionCheck === "error" ? "판본을 확인하지 못했어요. 다시 시도해 주세요." : undefined
  } : undefined;
  const canRequestManual = !hasLink && !displayedRevision && !isSending && !retryTurn &&
    latestMessage?.answerStatus === "insufficient_evidence";

  function openManualRequest(query?: string, category?: string) {
    router.push({ pathname: "/manual-request", params: { returnTo: "chat", ...manualRequestParams(query, category) } });
  }

  const scrollControls = short || externalAiAvailable || (scopeLabel?.length ?? 0) > 48;
  const canDelete = Boolean(activeConversation.current.session?.token && !activeConversation.current.sessionUnavailable);
  const controls = (
    <>
      <View style={styles.header}>
        <View style={styles.title}>
          <Icon name="sparkles" color="ai" size={22} />
          <Text accessibilityRole="header" variant="title">AI에게 질문</Text>
        </View>
        {messages.length > 0 ? (
          <View style={styles.statusActions}>
            {canDelete ? (
              <Button label="대화 삭제" variant="link" size="sm" disabled={isSending || editionCheck === "checking"}
                onPress={() => setDialog("confirm")} />
            ) : null}
            <Button
              label="새 대화"
              leadingIcon="add-outline"
              accessibilityHint={canDelete ? "이전 대화의 삭제 여부를 선택합니다." : "화면의 대화를 비우고 새로 시작합니다."}
              variant="secondary"
              size="sm"
              onPress={canDelete ? () => setDialog("restart") : startNewConversation}
            />
          </View>
        ) : null}
      </View>
      {deleted ? <Text accessibilityLiveRegion="polite">서버에서 이 대화를 삭제했어요.</Text> : null}
      {externalAiAvailable && !scopeBlocked ? (
        <View style={styles.status}>
          <Text color="textSecondary">
            {externalAiConsent
              ? "이 대화에서 Google Gemini 사용에 동의했어요."
              : "동의하면 Google Gemini에 질문과 전송이 허용된 설명서 근거를 보내 검색과 답변 생성에 사용해요. 동의 없이도 질문할 수 있어요."}
          </Text>
          <View style={styles.statusActions}>
            <Button size="sm" variant="secondary" disabled={isSending}
              label={externalAiConsent ? "동의 철회" : "Gemini 전송에 동의"}
              onPress={() => setExternalAiConsent(!externalAiConsent)} />
            <Button size="sm" variant="link" label="개인정보 안내" onPress={() => router.push("/privacy")} />
          </View>
        </View>
      ) : null}
      {scopeLabel ? (
        <View style={styles.contextRow}>
          <Button
            label={scopeLabel}
            leadingIcon="book-outline"
            accessibilityLabel={`${scopeLabel} 질문 대상 해제`}
            variant="secondary"
            size="sm"
            trailingIcon="close"
            onPress={() => selectedModel || displayedRevision ? changeManual(undefined) : resetConversation(linkKey)}
            style={styles.scopeButton}
          />
          {canChooseEdition ? (
            <Button
              label={displayedEdition ? "판본 변경" : "판본 선택"}
              variant="link"
              size="sm"
              aria-expanded={editionsOpen}
              trailingIcon={editionsOpen ? "chevron-up" : "chevron-down"}
              onPress={() => setEditionsOpen((open) => !open)}
            />
          ) : null}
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
  const reportConversation = activeConversation.current;
  const reportSession = reportConversation.session;
  const reportToken = reportSession?.token;

  return (
    <KeyboardAvoidingView behavior={Platform.select({ ios: "padding", android: "height" })} style={styles.keyboard}>
      <Screen hasBottomTab contentContainerStyle={styles.conversation}>
        {dialog === "restart" ? (
          <View style={styles.status}>
            <Text variant="title" accessibilityRole="header">새 대화를 시작할까요?</Text>
            <Text>이전 대화는 서버에 남고 이 화면에서 직접 삭제할 수 없어요. 지우려면 먼저 대화 삭제를 선택해 주세요.</Text>
            <View style={styles.statusActions}>
              <Button label="취소" variant="secondary" onPress={() => setDialog(undefined)} />
              <Button label="대화 삭제" variant="secondary" onPress={() => setDialog("confirm")} />
              <Button label="새 대화 시작" onPress={startNewConversation} />
            </View>
          </View>
        ) : dialog ? (
          <View style={styles.status}>
            <Text variant="title" accessibilityRole="header">이 대화를 삭제할까요?</Text>
            <Text>서버의 질문, 답변, 인용과 이 대화의 신고 기록을 삭제해요. 삭제한 대화는 복구할 수 없어요.</Text>
            {dialog === "failed" ? (
              <Text color="danger" accessibilityRole="alert">삭제를 확인하지 못했어요. 다시 시도해 주세요.</Text>
            ) : null}
            <View style={styles.statusActions}>
              <Button label="취소" variant="secondary" disabled={dialog === "deleting"} onPress={() => setDialog(undefined)} />
              <Button label="서버에서 삭제" loading={dialog === "deleting"} onPress={() => void removeConversation()} />
            </View>
          </View>
        ) : null}
        <View
          style={[styles.body, dialog && styles.hidden]}
          onLayout={({ nativeEvent }) => setShort(nativeEvent.layout.height < 420)}
        >
          {!scrollControls ? controls : null}
          <ChatMessageList
            header={scrollControls || showIntake ? (
              <>
                {scrollControls ? controls : null}
                {canChooseEdition && editionsOpen ? (
                  <View style={styles.editionChoices}>
                    <Chip label="전체 판본" active={!displayedEdition} onPress={() => selectEdition()} />
                    {editionChoices.map(({ revision, label }) => (
                      <Chip
                        key={revision.id}
                        label={label}
                        active={displayedEdition?.revision.id === revision.id}
                        onPress={() => selectEdition(revision)}
                      />
                    ))}
                  </View>
                ) : null}
                {showIntake ? (
                  <DeviceIntake
                    filter={filter}
                    setFilter={setFilter}
                    short={short}
                    selectedManual={selectedManual}
                    questionTopics={(selectedManual?.modelOptions?.length ?? 0) < 2 ? topicEdition?.questionTopics : undefined}
                    onTopicSelect={(topic) => {
                      const draft = `${topic}에 대해 알려주세요.`;
                      activeConversation.current.topicDraft = draft;
                      setInput(draft);
                    }}
                    recentManuals={recentManuals}
                    recentManualError={recentManualError}
                    onRecentManualSelect={openRecentManual}
                    onClearRecentManuals={() => void clearRecentHistory()}
                    onOpenSavedManuals={() => router.push("/saved-manuals")}
                    onManualSelect={changeManual}
                    onRequestManual={openManualRequest}
                    onIssueSelect={(issue) => setInput(`${selectedModel || filter.category?.name || "이 기기"}에서 ${issue}`)}
                  />
                ) : null}
              </>
            ) : undefined}
            footer={short ? retry : null}
            messages={messages}
            isSending={isSending}
            onClarificationSelect={retryTurn ? undefined : chooseManualOption}
            onReportAnswer={reportSession && reportToken && !reportConversation.sessionUnavailable ? (messageId, reason, detail, signal) => {
              if (activeConversation.current !== reportConversation || reportConversation.session !== reportSession || signal.aborted) {
                return Promise.reject(new Error("대화가 변경되었어요."));
              }
              return reportChatAnswer({ sessionId: reportSession.id, sessionToken: reportToken, messageId, reason, detail, signal });
            } : undefined}
            editionAction={editionAction}
            onOpenManual={(citation, modelAlias) => router.push({
              pathname: "/manual",
              params: { id: citation.manualId, revisionId: citation.revisionId, modelAlias, returnTo: "chat" }
            })}
            onRequestManual={canRequestManual ? () => openManualRequest(filter.query, filter.category?.name) : undefined}
          />
          {!short ? retry : null}
          {!scopeBlocked && !activeConversation.current.sessionUnavailable && !retryTurn ? (
            <ChatComposer
              short={short}
              value={input}
              disabled={needsProduct || isSending || editionCheck === "checking"}
              busyLabel={needsProduct ? "제품을 선택한 뒤 질문해 주세요." : editionCheck === "checking" ? "판본 확인 중" : undefined}
              onChangeText={(value) => {
                activeConversation.current.topicDraft = undefined;
                setInput(value);
              }}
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
  hidden: { display: "none" },
  header: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", minHeight: 44, marginBottom: spacing.xs },
  title: { alignItems: "center", flexDirection: "row", gap: spacing.xs },
  status: { gap: spacing.sm, paddingVertical: spacing.md },
  statusActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  contextRow: { alignItems: "flex-start", flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.xs },
  editionChoices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  scopeButton: { maxWidth: "100%" }
});
