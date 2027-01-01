import { Link } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from "react-native";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  SectionHeader,
  Text
} from "@/components/ui";
import type { ManualSummary } from "@/lib/api";
import { useManualLink } from "@/lib/useManualLink";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { useResponsiveLayout } from "@/theme/responsive";
import { radii, spacing } from "@/theme/tokens";

import { getProductImage } from "./products";

type ManualListProps = {
  emptyAction?: ReactNode;
  emptyDescription: string;
  emptyTitle: string;
  loading?: boolean;
  manuals: ManualSummary[];
  onAskManual?: (manual: ManualSummary) => void;
  title: string;
};

export function ManualList({
  emptyAction,
  emptyDescription,
  emptyTitle,
  loading = false,
  manuals,
  onAskManual,
  title
}: ManualListProps) {
  const styles = useStyles();
  const { width } = useResponsiveLayout();
  const twoColumns = width >= 720 && manuals.length > 1;

  return (
    <View style={styles.section}>
      <SectionHeader title={title} count={loading ? undefined : manuals.length} />
      {loading ? (
        <View style={styles.loading} accessibilityLiveRegion="polite">
          <ActivityIndicator />
          <Text color="textSecondary">설명서를 찾고 있어요.</Text>
        </View>
      ) : manuals.length > 0 ? (
        <View style={styles.grid}>
          {manuals.map((manual) => (
            <ManualCard key={manual.id} manual={manual} onAskManual={onAskManual} twoColumns={twoColumns} />
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          <EmptyState title={emptyTitle} description={emptyDescription} icon="search-outline" />
          {emptyAction ? <View style={styles.emptyAction}>{emptyAction}</View> : null}
        </View>
      )}
    </View>
  );
}

type ManualCardProps = {
  manual: ManualSummary;
  onAskManual?: (manual: ManualSummary) => void;
  twoColumns: boolean;
};

function ManualCard({ manual, onAskManual, twoColumns }: ManualCardProps) {
  const styles = useStyles();
  const { linkError, openLink } = useManualLink();
  const image = getProductImage(manual.category.name);
  const isSample = manual.sourceType === "sample";
  const isPending = manual.ingestionStatus === "pending";
  const badgeTone = isSample ? "neutral" : isPending ? "warning" : "success";
  const badgeLabel = isSample ? "샘플" : isPending ? "등록 대기" : manual.pdfUrl ? "PDF" : "설명서";
  const pathLabel = manual.manufacturer
    ? `${manual.manufacturer.name} · ${manual.category.name}`
    : manual.category.name;
  const modelLabel = manual.matchedModelName ?? manual.modelName;
  const ask = manual.aiStatus === "ready" ? onAskManual : undefined;
  const aiStatusLabel = onAskManual && (manual.aiStatus === "pending" ? "AI 질문 준비 중"
    : manual.aiStatus === "unavailable" ? "AI 질문 이용 불가" : undefined);

  return (
    <Card variant="outlined" padding="md" style={[styles.card, twoColumns && styles.half]}>
      <Link href={{ pathname: "/manual", params: { id: manual.id, modelAlias: manual.matchedModelName ?? undefined } }} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${modelLabel ?? manual.title} 상세보기`}
          style={styles.details}
        >
          <View style={styles.cardHeader}>
            {image ? (
              <Image source={image} style={[styles.thumbnail, styles.image]} resizeMode="contain" accessible={false} />
            ) : (
              <View style={[styles.thumbnail, styles.documentIcon]}>
                <Icon name="book-outline" color="primary" size="lg" />
              </View>
            )}
            <View style={styles.headerCopy}>
              <Text variant="caption" color="textSecondary">{pathLabel}</Text>
              <Text variant="heading">{manual.title}</Text>
            </View>
            <Icon name="chevron-forward" size="sm" color="textSecondary" />
          </View>
          <View style={styles.model}>
            <Badge label={badgeLabel} tone={badgeTone} />
            <Text variant="label" color="textSecondary" style={styles.modelName}>{modelLabel ?? "공용 모델"}</Text>
          </View>
          {manual.summary?.trim() ? <Text color="textSecondary">{manual.summary}</Text> : null}
        </Pressable>
      </Link>

      {manual.sourceUrl || manual.pdfUrl || ask || aiStatusLabel ? (
        <View style={styles.footer}>
          {manual.sourceUrl ? (
            <Button
              label="원문"
              variant="link"
              size="sm"
              trailingIcon="open-outline"
              accessibilityLabel={`${manual.title}, 원문`}
              onPress={() => openLink(manual.sourceUrl!)}
            />
          ) : null}
          {manual.pdfUrl ? (
            <Button
              label="PDF"
              variant="secondary"
              size="sm"
              leadingIcon="document-outline"
              accessibilityLabel={`${manual.title}, PDF`}
              onPress={() => openLink(manual.pdfUrl!)}
            />
          ) : null}
          {ask ? (
            <Button
              label="AI 질문"
              variant="primary"
              size="sm"
              leadingIcon="sparkles-outline"
              onPress={() => ask(manual)}
            />
          ) : aiStatusLabel ? <Text variant="caption" color="textSecondary">{aiStatusLabel}</Text> : null}
        </View>
      ) : null}
      {linkError ? <Text accessibilityRole="alert" color="danger">설명서 링크를 열지 못했어요.</Text> : null}
    </Card>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: {
    marginTop: spacing.xl
  },
  loading: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl
  },
  list: {
    gap: spacing.sm
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.sm
  },
  emptyAction: {
    alignItems: "center"
  },
  card: {
    borderRadius: radii.xl,
    width: "100%"
  },
  half: { width: "49%" },
  cardHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm
  },
  thumbnail: { width: "18%", maxWidth: 58, aspectRatio: 1, borderRadius: radii.lg },
  image: { height: "auto", backgroundColor: "#fff" },
  documentIcon: {
    alignItems: "center",
    backgroundColor: colors.primarySoft,
    justifyContent: "center"
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xxs,
    minWidth: 0
  },
  details: {
    flexGrow: 1,
    gap: spacing.sm
  },
  footer: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    justifyContent: "flex-end",
    marginTop: spacing.md,
    paddingTop: spacing.sm
  },
  model: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs
  },
  modelName: { flexShrink: 1 }
}));
