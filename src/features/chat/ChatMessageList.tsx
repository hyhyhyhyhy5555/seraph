import { useRef, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from "react-native";
import type { ScrollViewInstance } from "react-native";

import { ManualSourceCredit } from "@/components/ManualSourceCredit";
import { Button, Card, Icon, Text } from "@/components/ui";
import type { RagCitation } from "@/lib/api";
import { createThemedStyles, useThemeColors } from "@/theme/ThemeProvider";
import { radii, spacing } from "@/theme/tokens";

import type { ChatMessage } from "./types";

type ChatMessageListProps = {
  isSending: boolean;
  messages: ChatMessage[];
};

export function ChatMessageList({ isSending, messages }: ChatMessageListProps) {
  const styles = useStyles();
  const scrollRef = useRef<ScrollViewInstance>(null);

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
    >
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} />
      ))}
      {isSending ? <LoadingMessage /> : null}
    </ScrollView>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const styles = useStyles();
  const isUser = message.role === "user";
  const citations = !isUser && message.answerStatus !== "insufficient_evidence" ? message.citations : undefined;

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
          <View style={styles.citationList}>
            {citations.map((citation) => (
              <CitationCard citation={citation} key={citation.chunkId} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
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
  const pdfLink = { url: citation.pdfUrl, label: "근거 PDF 열기" };
  const sectionLink = { url: citation.sectionUrl, label: "인용 섹션 열기" };
  const sourceLink = { url: citation.sourceUrl, label: "설명서 출처 열기" };
  const links = pageRange != null ? [pdfLink, sectionLink, sourceLink] : [sectionLink, pdfLink, sourceLink];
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
  citationList: {
    gap: spacing.xs,
    marginTop: spacing.sm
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
