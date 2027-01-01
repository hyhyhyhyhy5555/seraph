import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { LayoutChangeEvent, ScrollViewInstance } from "react-native";

import { ManualSourceCredit } from "@/components/ManualSourceCredit";
import { Button, Card, Icon, Text } from "@/components/ui";
import type { ChatManualOption, RagCitation } from "@/lib/api";
import { useManualLink } from "@/lib/useManualLink";
import { createThemedStyles, useThemeColors } from "@/theme/ThemeProvider";
import { radii, sizes, spacing } from "@/theme/tokens";

import { AnswerReport, type AnswerReportSubmit } from "./AnswerReport";
import { chatManualLabel, type ChatMessage } from "./types";

type ChatMessageListProps = {
  header?: ReactNode;
  footer?: ReactNode;
  isSending: boolean;
  messages: ChatMessage[];
  onClarificationSelect?: (messageId: string, option: ChatManualOption) => void;
  onRequestManual?: () => void;
  onOpenManual?: (citation: RagCitation, modelAlias?: string) => void;
  onReportAnswer?: AnswerReportSubmit;
  editionAction?: { onPress: () => void; loading: boolean; error?: string };
};

type CitationEntry = { citation: RagCitation; position: number };
type CitationAnchor = RefObject<ComponentRef<typeof View> | null>;

function groupCitations(citations: RagCitation[]) {
  const groups = new Map<string, CitationEntry[]>();
  citations.forEach((citation, index) => {
    const key = citation.revisionId ? `${citation.manualId}/${citation.revisionId}` : citation.chunkId;
    const entry = { citation, position: index + 1 };
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  });
  return [...groups];
}

export function ChatMessageList({ header, footer, isSending, messages, onClarificationSelect, onRequestManual, onOpenManual, editionAction, onReportAnswer }: ChatMessageListProps) {
  const styles = useStyles();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollOffset = useRef(0);
  const detailPosition = useRef<{ messages: ChatMessage[]; y: number; anchor: CitationAnchor; top?: number } | null>(null);
  const lastAutoScroll = useRef<{ messages: ChatMessage[]; isSending: boolean }>(null);

  useFocusEffect(useCallback(() => {
    const saved = detailPosition.current;
    detailPosition.current = null;
    if (saved?.messages !== messages) return;
    // Wait for the chat screen to be visible again before restoring its scroll offset.
    let active = true;
    const restorePosition = () => {
      const restore = (y: number) => {
        if (active) scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: false });
      };
      const content = scrollRef.current?.getInnerViewRef?.();
      const { anchor, top } = saved;
      if (!content || !anchor.current || top === undefined) return restore(saved.y);
      anchor.current.measureLayout(content, (_, nextTop) => restore(saved.y + nextTop - top), () => restore(saved.y));
    };
    // The returning tab can rearrange its header after the first layout pass.
    let frame = requestAnimationFrame(() => {
      if (saved.top === undefined) return restorePosition();
      frame = requestAnimationFrame(restorePosition);
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [messages]));

  function scrollToLatestMessage(answerTop?: number) {
    if (messages.length === 0 && !isSending) {
      if (lastAutoScroll.current) scrollRef.current?.scrollTo({ y: 0, animated: false });
      lastAutoScroll.current = null;
      return;
    }
    if (!isSending && messages.at(-1)?.role === "assistant" && answerTop === undefined) return;
    if (lastAutoScroll.current?.messages === messages && lastAutoScroll.current.isSending === isSending) return;
    lastAutoScroll.current = { messages, isSending };
    if (answerTop !== undefined) scrollRef.current?.scrollTo({ y: answerTop, animated: true });
    else scrollRef.current?.scrollToEnd({ animated: true });
  }

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scrollToLatestMessage()}
      onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
    >
      {header}
      {messages.map((message, index) => (
        <MessageBubble
          key={message.id}
          message={message}
          isSending={isSending}
          onLayout={!isSending && index === messages.length - 1 && message.role === "assistant"
            ? (event) => scrollToLatestMessage(event.nativeEvent.layout.y)
            : undefined}
          onClarificationSelect={index === messages.length - 1 ? onClarificationSelect : undefined}
          onRequestManual={index === messages.length - 1 ? onRequestManual : undefined}
          onReportAnswer={onReportAnswer}
          onOpenManual={onOpenManual && ((citation, alias, anchor) => {
            const content = scrollRef.current?.getInnerViewRef?.();
            const y = scrollOffset.current;
            const open = (top?: number) => {
              detailPosition.current = { messages, y, anchor, top };
              onOpenManual(citation, alias);
            };
            if (!content || !anchor.current) return open();
            anchor.current.measureLayout(content, (_, top) => open(top), () => open());
          })}
          editionAction={index === messages.length - 1 ? editionAction : undefined}
        />
      ))}
      {isSending ? <LoadingMessage /> : null}
      {footer}
    </ScrollView>
  );
}

function MessageBubble({ message, isSending, onLayout, onClarificationSelect, onRequestManual, onOpenManual, editionAction, onReportAnswer }: {
  message: ChatMessage;
  isSending: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  onClarificationSelect?: ChatMessageListProps["onClarificationSelect"];
  onRequestManual?: ChatMessageListProps["onRequestManual"];
  onOpenManual?: (citation: RagCitation, alias: string | undefined, anchor: CitationAnchor) => void;
  onReportAnswer?: AnswerReportSubmit;
  editionAction?: ChatMessageListProps["editionAction"];
}) {
  const styles = useStyles();
  const isUser = message.role === "user";
  const citations = !isUser && message.answerStatus !== "insufficient_evidence" ? message.citations : undefined;
  const options = !isUser && onClarificationSelect ? message.clarification?.options : undefined;

  return (
    <View onLayout={onLayout} style={[styles.messageRow, isUser && styles.userMessageRow]}>
      {!isUser ? (
        <View style={styles.avatar}>
          <Icon name="sparkles" size="md" color="ai" />
        </View>
      ) : null}
      <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
        <Text selectable color={isUser ? "signalInk" : "text"}>{message.text}</Text>
        {editionAction ? (
          <View style={styles.responseDetails}>
            {editionAction.error || editionAction.loading ? (
              <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">
                {editionAction.loading ? "질문할 판본을 확인 중이에요." : editionAction.error}
              </Text>
            ) : null}
            <Button
              label={editionAction.error ? "판본 다시 확인" : "이 설명서로 계속 질문"}
              leadingIcon="book-outline"
              variant="secondary"
              size="sm"
              loading={editionAction.loading}
              disabled={isSending}
              onPress={editionAction.onPress}
            />
          </View>
        ) : null}
        {citations?.length ? (
          <View style={styles.responseDetails}>
            <Text color="textSecondary" variant="label">참고한 설명서</Text>
            {groupCitations(citations).map(([key, entries]) => (
              <CitationCard key={key} entries={entries} identifyActions={citations.length > 1}
                onOpenManual={onOpenManual && ((anchor) => onOpenManual(entries[0].citation, message.resolvedModelAlias, anchor))} />
            ))}
          </View>
        ) : null}
        {options?.length && onClarificationSelect ? (
          <View style={styles.responseDetails}>
            {options.map((option) => (
              <ManualOptionButton
                key={`${option.manualId}-${option.revisionId}`}
                option={option}
                disabled={isSending}
                onPress={() => onClarificationSelect(message.id, option)}
              />
            ))}
            {message.clarificationFailed && !isSending ? (
              <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">
                답변을 불러오지 못했어요. 설명서를 다시 선택해 주세요.
              </Text>
            ) : null}
          </View>
        ) : null}
        {onRequestManual ? (
          <View style={styles.responseDetails}>
            <Text variant="caption" color="textSecondary">{options?.length ? "찾는 제품이 없나요?" : "찾는 설명서가 없으면 요청할 수 있어요."}</Text>
            <Button label="설명서 요청하기" leadingIcon="add-outline" variant="secondary" size="sm" onPress={onRequestManual} />
          </View>
        ) : null}
        {!isUser && message.serverMessageId && onReportAnswer ? (
          <AnswerReport key={message.serverMessageId} messageId={message.serverMessageId} onSubmit={onReportAnswer} />
        ) : null}
      </View>
    </View>
  );
}

function ManualOptionButton({ option, disabled, onPress }: {
  option: ChatManualOption;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const label = chatManualLabel(option);
  const title = option.modelName && !label.includes(option.title) ? option.title : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, title].filter(Boolean).join(", ")}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.option, (pressed || disabled) && styles.optionDimmed]}
    >
      <Text variant="label">{label}</Text>
      {title ? <Text variant="caption" color="textSecondary">{title}</Text> : null}
    </Pressable>
  );
}

function LoadingMessage() {
  const styles = useStyles();
  const colors = useThemeColors();

  return (
    <View accessibilityLiveRegion="polite" style={styles.messageRow}>
      <View style={styles.avatar}>
        <Icon name="sparkles" size="md" color="ai" />
      </View>
      <View style={[styles.bubble, styles.assistantBubble, styles.loadingBubble]}>
        <ActivityIndicator color={colors.ai} size="small" />
        <Text color="textSecondary" style={styles.loadingText}>설명서에서 답을 찾고 있어요.</Text>
      </View>
    </View>
  );
}

function CitationCard({ entries, identifyActions, onOpenManual }: {
  entries: CitationEntry[];
  identifyActions: boolean;
  onOpenManual?: (anchor: CitationAnchor) => void;
}) {
  const styles = useStyles();
  const { linkError, openLink } = useManualLink();
  const detailButton = useRef<ComponentRef<typeof View>>(null);
  const { citation } = entries[0];
  const software = citation.softwareVersion && citation.softwareVersion !== citation.versionLabel
    ? `소프트웨어 ${citation.softwareVersion}` : null;
  const details = [citation.manufacturerName, citation.modelName, citation.versionLabel, software].filter(Boolean).join(" · ");
  const identity = [citation.title, citation.versionLabel, software].filter(Boolean).join(", ");
  const attribution = entries.find((entry) => entry.citation.attribution)?.citation.attribution;

  return (
    <Card padding="sm" variant="outlined" style={styles.citationCard}>
      <View style={styles.citationHeading}>
        <Icon name="book-outline" size="sm" color="primary" />
        <Text accessibilityRole="header" variant="label" style={styles.citationTitle}>{citation.title}</Text>
      </View>
      {details ? <Text variant="caption" color="textSecondary">{details}</Text> : null}
      {onOpenManual && citation.revisionId ? (
        <Button ref={detailButton} label="설명서 상세 보기" accessibilityLabel={`${identity}, 설명서 상세 보기`}
          variant="secondary" size="sm" onPress={() => onOpenManual(detailButton)} />
      ) : null}
      {entries.map((entry, index) => (
        <CitationEvidence
          key={entry.citation.chunkId}
          citation={entry.citation}
          actionContext={identifyActions ? `${identity}, 근거 ${entry.position}` : undefined}
          showSection={entries.length > 1}
          separated={index > 0}
          onOpen={openLink}
        />
      ))}
      <ManualSourceCredit attribution={attribution} onOpen={openLink} />
      {linkError ? (
        <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">출처를 열 수 없습니다.</Text>
      ) : null}
    </Card>
  );
}

function CitationEvidence({ citation, actionContext, showSection, separated, onOpen }: {
  citation: RagCitation;
  actionContext?: string;
  showSection: boolean;
  separated: boolean;
  onOpen: (url: string) => Promise<void>;
}) {
  const styles = useStyles();
  const [excerptExpanded, setExcerptExpanded] = useState(false);
  const excerpt = citation.excerpt?.trim();
  const excerptLabel = excerptExpanded ? "근거 발췌 접기" : "근거 발췌 보기";
  const { pageStart, pageEnd, pdfEvidencePage, pdfPageUrl } = citation;
  const pageRange = pageStart != null && pageEnd != null && pageStart !== pageEnd
    ? `${pageStart}–${pageEnd}`
    : pageStart ?? pageEnd;
  const sectionTitle = citation.sectionTitle?.trim();
  const pageLabel = pageRange != null ? `${pageRange}쪽` : undefined;
  const location = pageLabel
    ? [pageLabel, showSection && sectionTitle].filter(Boolean).join(" · ")
    : sectionTitle && `섹션 ${sectionTitle}`;
  const actionLabel = (label: string) => actionContext
    ? [label, actionContext, location].filter(Boolean).join(", ") : label;
  const hasExactPage = pdfEvidencePage != null && Number.isSafeInteger(pdfEvidencePage) && pdfEvidencePage > 0 &&
    pdfPageUrl?.slice(pdfPageUrl.indexOf("#")) === `#page=${pdfEvidencePage}`;
  const pdfPageLink = { url: pdfPageUrl, label: hasExactPage ? `PDF ${pdfEvidencePage}쪽 열기` : "인용 쪽 PDF 열기" };
  const pdfLink = { url: citation.pdfUrl, label: "근거 PDF 열기" };
  const sectionLink = { url: citation.sectionUrl, label: "인용 섹션 열기" };
  const sourceLink = { url: citation.sourceUrl, label: "설명서 출처 열기" };
  const links = pageRange != null ? [pdfPageLink, pdfLink, sectionLink, sourceLink] : [sectionLink, pdfLink, sourceLink];
  const { url: linkUrl, label: linkLabel } = links.find(({ url }) => url && /^https?:\/\//i.test(url)) ?? {};

  return (
    <View style={[styles.citationEvidence, separated && styles.separatedCitationEvidence]}>
      {location ? <Text variant="caption" color="textSecondary">{location}</Text> : null}
      {excerpt ? (
        <Button
          accessibilityActions={[{ name: excerptExpanded ? "collapse" : "expand", label: actionLabel(excerptLabel) }]}
          accessibilityLabel={actionLabel(excerptLabel)}
          aria-expanded={excerptExpanded}
          label={excerptLabel}
          size="sm"
          trailingIcon={excerptExpanded ? "chevron-up" : "chevron-down"}
          variant="link"
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === "expand" || actionName === "collapse") setExcerptExpanded(actionName === "expand");
          }}
          onPress={() => setExcerptExpanded((current) => !current)}
          style={styles.citationButton}
        />
      ) : null}
      {excerptExpanded && excerpt ? <Text selectable style={styles.excerpt}>{excerpt}</Text> : null}
      {linkUrl && linkLabel ? (
        <Button
          accessibilityLabel={actionLabel(linkLabel)}
          label={linkLabel}
          variant="link"
          size="sm"
          trailingIcon="open-outline"
          onPress={() => void onOpen(linkUrl)}
          style={styles.citationButton}
        />
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  scroll: {
    // Browser scroll anchoring can override the restored offset when a hidden tab reappears.
    ...Platform.select({ web: { overflowAnchor: "none" } }),
    flex: 1,
    minHeight: 0
  },
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
    paddingTop: spacing.xs
  },
  messageRow: {
    alignItems: "flex-start",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: spacing.xs,
    maxWidth: "100%"
  },
  userMessageRow: {
    alignSelf: "flex-end",
    justifyContent: "flex-end",
    maxWidth: "84%"
  },
  avatar: {
    alignItems: "center",
    height: 34,
    justifyContent: "center",
    width: 26
  },
  bubble: {
    flexShrink: 1,
    minWidth: 0
  },
  assistantBubble: {
    paddingTop: spacing.xxs
  },
  userBubble: {
    backgroundColor: colors.signal,
    borderRadius: radii.xl,
    borderBottomRightRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  loadingBubble: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs
  },
  loadingText: { flexShrink: 1 },
  responseDetails: {
    gap: spacing.xs,
    marginTop: spacing.md
  },
  option: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xxs,
    justifyContent: "center",
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs
  },
  optionDimmed: {
    opacity: 0.55
  },
  citationCard: {
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 0,
    gap: spacing.xs,
    padding: spacing.md
  },
  citationHeading: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.xs
  },
  citationTitle: {
    flex: 1
  },
  citationEvidence: {
    gap: spacing.xxs
  },
  separatedCitationEvidence: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: spacing.xs
  },
  citationButton: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: 0
  },
  excerpt: {
    borderLeftColor: colors.signal,
    borderLeftWidth: 3,
    paddingLeft: spacing.sm
  }
}));
