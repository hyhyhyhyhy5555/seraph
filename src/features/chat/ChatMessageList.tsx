import { useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { ScrollViewInstance } from "react-native";

import { ManualSourceCredit } from "@/components/ManualSourceCredit";
import { Button, Card, Icon, Text } from "@/components/ui";
import type { ChatManualOption, RagCitation } from "@/lib/api";
import { createThemedStyles, useThemeColors } from "@/theme/ThemeProvider";
import { radii, sizes, spacing } from "@/theme/tokens";

import { chatManualLabel, type ChatMessage } from "./types";

type ChatMessageListProps = {
  header?: ReactNode;
  isSending: boolean;
  messages: ChatMessage[];
  onClarificationSelect?: (messageId: string, option: ChatManualOption) => void;
  onRequestManual?: () => void;
};

export function ChatMessageList({ header, isSending, messages, onClarificationSelect, onRequestManual }: ChatMessageListProps) {
  const styles = useStyles();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const lastAutoScroll = useRef<{ messages: ChatMessage[]; isSending: boolean }>(null);

  function scrollToLatestMessage() {
    if (messages.length === 0 && !isSending) {
      if (lastAutoScroll.current) scrollRef.current?.scrollTo({ y: 0, animated: false });
      lastAutoScroll.current = null;
      return;
    }
    if (lastAutoScroll.current?.messages === messages && lastAutoScroll.current.isSending === isSending) return;
    lastAutoScroll.current = { messages, isSending };
    scrollRef.current?.scrollToEnd({ animated: true });
  }

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={scrollToLatestMessage}
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
    >
      {header}
      {messages.map((message, index) => (
        <MessageBubble
          key={message.id}
          message={message}
          isSending={isSending}
          onClarificationSelect={index === messages.length - 1 ? onClarificationSelect : undefined}
          onRequestManual={index === messages.length - 1 ? onRequestManual : undefined}
        />
      ))}
      {isSending ? <LoadingMessage /> : null}
    </ScrollView>
  );
}

function MessageBubble({ message, isSending, onClarificationSelect, onRequestManual }: {
  message: ChatMessage;
  isSending: boolean;
  onClarificationSelect?: ChatMessageListProps["onClarificationSelect"];
  onRequestManual?: ChatMessageListProps["onRequestManual"];
}) {
  const styles = useStyles();
  const isUser = message.role === "user";
  const citations = !isUser && message.answerStatus !== "insufficient_evidence" ? message.citations : undefined;
  const options = !isUser && onClarificationSelect ? message.clarification?.options : undefined;

  return (
    <View style={[styles.messageRow, isUser && styles.userMessageRow]}>
      {!isUser ? (
        <View style={styles.avatar}>
          <Icon name="sparkles" size="sm" color="onPrimary" />
        </View>
      ) : null}
      <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
        <Text color={isUser ? "onPrimary" : "text"}>{message.text}</Text>
        {citations?.length ? (
          <View style={styles.responseDetails}>
            {citations.map((citation) => (
              <CitationCard citation={citation} key={citation.chunkId} />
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
            <Text variant="caption" color="textSecondary">찾는 설명서가 없으면 요청할 수 있어요.</Text>
            <Button label="설명서 요청하기" leadingIcon="add-outline" variant="secondary" size="sm" onPress={onRequestManual} />
          </View>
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
        <Icon name="sparkles" size="sm" color="onPrimary" />
      </View>
      <View style={[styles.bubble, styles.assistantBubble, styles.loadingBubble]}>
        <ActivityIndicator color={colors.primary} size="small" />
        <Text color="textSecondary">설명서에서 근거를 찾는 중입니다</Text>
      </View>
    </View>
  );
}

function CitationCard({ citation }: { citation: RagCitation }) {
  const styles = useStyles();
  const [linkError, setLinkError] = useState(false);
  const [excerptExpanded, setExcerptExpanded] = useState(false);
  const excerpt = citation.excerpt?.trim();
  const excerptLabel = excerptExpanded ? "근거 발췌 접기" : "근거 발췌 보기";
  const { pageStart, pageEnd } = citation;
  const pageRange = pageStart != null && pageEnd != null && pageStart !== pageEnd
    ? `${pageStart}–${pageEnd}`
    : pageStart ?? pageEnd;
  const sectionTitle = citation.sectionTitle?.trim();
  const location = pageRange != null ? `${pageRange}쪽` : sectionTitle && `섹션 ${sectionTitle}`;
  const details = [
    location,
    citation.manufacturerName,
    citation.modelName,
    citation.versionLabel,
    citation.softwareVersion && citation.softwareVersion !== citation.versionLabel ? `소프트웨어 ${citation.softwareVersion}` : null
  ].filter(Boolean).join(" · ");
  const pdfPageLink = { url: citation.pdfPageUrl, label: "인용 쪽 PDF 열기" };
  const pdfLink = { url: citation.pdfUrl, label: "근거 PDF 열기" };
  const sectionLink = { url: citation.sectionUrl, label: "인용 섹션 열기" };
  const sourceLink = { url: citation.sourceUrl, label: "설명서 출처 열기" };
  const links = pageRange != null ? [pdfPageLink, pdfLink, sectionLink, sourceLink] : [sectionLink, pdfLink, sourceLink];
  const { url: linkUrl, label: linkLabel } = links.find(({ url }) => url && /^https?:\/\//i.test(url)) ?? {};

  async function openLink(url: string) {
    setLinkError(false);
    try {
      await Linking.openURL(url);
    } catch {
      setLinkError(true);
    }
  }

  return (
    <Card padding="sm" variant="outlined" style={styles.citationCard}>
      <View style={styles.citationHeading}>
        <Icon name="bookmark-outline" size="sm" color="primary" />
        <Text variant="label" style={styles.citationTitle}>
          {citation.title}
        </Text>
      </View>
      {details ? <Text variant="caption" color="textSecondary">{details}</Text> : null}
      {excerpt ? (
        <Button
          accessibilityActions={[{ name: excerptExpanded ? "collapse" : "expand", label: excerptLabel }]}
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
      {excerptExpanded && excerpt ? <Text selectable>{excerpt}</Text> : null}
      {linkUrl && linkLabel ? (
        <Button
          label={linkLabel}
          variant="link"
          size="sm"
          trailingIcon="open-outline"
          onPress={() => void openLink(linkUrl)}
          style={styles.citationButton}
        />
      ) : null}
      <ManualSourceCredit attribution={citation.attribution} onOpen={openLink} />
      {linkError ? (
        <Text accessibilityLiveRegion="polite" variant="caption" color="textSecondary">출처를 열 수 없습니다.</Text>
      ) : null}
    </Card>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  scroll: {
    flex: 1
  },
  content: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
    paddingTop: spacing.sm
  },
  messageRow: {
    alignItems: "flex-end",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: spacing.xs,
    maxWidth: "90%"
  },
  userMessageRow: {
    alignSelf: "flex-end",
    justifyContent: "flex-end",
    maxWidth: "84%"
  },
  avatar: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  bubble: {
    borderRadius: radii.lg,
    flexShrink: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  assistantBubble: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: radii.xxs,
    borderColor: colors.border,
    borderWidth: 1
  },
  userBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: radii.xxs
  },
  loadingBubble: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs
  },
  responseDetails: {
    gap: spacing.xs,
    marginTop: spacing.sm
  },
  option: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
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
    gap: spacing.xs
  },
  citationHeading: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.xs
  },
  citationTitle: {
    flex: 1
  },
  citationButton: {
    alignSelf: "flex-start"
  }
}));
