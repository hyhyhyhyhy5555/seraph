import { Link } from "expo-router";
import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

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
import { createThemedStyles } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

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

  return (
    <View style={styles.section}>
      <SectionHeader title={title} count={manuals.length} />
      {loading ? (
        <Card variant="elevated" padding="lg">
          <Text color="textSecondary">등록된 설명서를 불러오는 중입니다...</Text>
        </Card>
      ) : manuals.length > 0 ? (
        <View style={styles.list}>
          {manuals.map((manual) => (
            <ManualCard key={manual.id} manual={manual} onAskManual={onAskManual} />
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
};

function ManualCard({ manual, onAskManual }: ManualCardProps) {
  const styles = useStyles();
  const manufacturerLabel = manual.manufacturer?.name ?? "제조사 미상";
  const isSample = manual.sourceType === "sample";
  const isPending = manual.ingestionStatus === "pending";
  const badgeTone = isSample ? "neutral" : isPending ? "warning" : "success";
  const badgeLabel = isSample
    ? `샘플 · ${manufacturerLabel}`
    : isPending
      ? `대기 · ${manufacturerLabel}`
      : `PDF · ${manufacturerLabel}`;
  const pathLabel = manual.manufacturer
    ? `${manual.category.name}  /  ${manual.manufacturer.name}`
    : manual.category.name;
  const modelLabel = manual.matchedModelName ?? manual.modelName;

  return (
    <Card variant="outlined" padding="lg" style={styles.card}>
      <Link href={{ pathname: "/manual", params: { id: manual.id } }} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${modelLabel ?? manual.title} 상세보기`}
          style={({ pressed }) => [styles.details, pressed && styles.pressed]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.documentIcon}>
              <Icon name="document-text-outline" color="primary" />
            </View>
            <View style={styles.headerCopy}>
              <Text variant="caption" color="textSecondary" numberOfLines={1}>{pathLabel}</Text>
              <Text variant="heading">{manual.title}</Text>
            </View>
            <Badge label={badgeLabel} tone={badgeTone} />
            <Icon name="chevron-forward" size="sm" color="textSecondary" />
          </View>
          {manual.summary?.trim() ? <Text color="textSecondary">{manual.summary}</Text> : null}
          <View style={styles.model}>
            <Icon name="hardware-chip-outline" size="sm" color="textTertiary" />
            <Text variant="caption" color="textSecondary">{modelLabel ?? "공용 모델"}</Text>
          </View>
        </Pressable>
      </Link>

      {manual.sourceUrl || manual.pdfUrl || onAskManual ? (
        <View style={styles.footer}>
          {manual.sourceUrl ? (
            <Button
              label="원문"
              variant="link"
              size="sm"
              trailingIcon="open-outline"
              onPress={() => void Linking.openURL(manual.sourceUrl!)}
            />
          ) : null}
          {manual.pdfUrl ? (
            <Button
              label="PDF"
              variant="secondary"
              size="sm"
              leadingIcon="document-outline"
              onPress={() => void Linking.openURL(manual.pdfUrl!)}
            />
          ) : null}
          {onAskManual ? (
            <Button
              label="AI 질문"
              variant="primary"
              size="sm"
              leadingIcon="sparkles-outline"
              onPress={() => onAskManual(manual)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: {
    marginTop: spacing.xl
  },
  list: {
    gap: spacing.sm
  },
  emptyAction: {
    alignItems: "center"
  },
  card: {
    borderColor: colors.border
  },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm
  },
  documentIcon: {
    alignItems: "center",
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
    borderRadius: 6,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xxs,
    minWidth: 0
  },
  details: {
    gap: spacing.sm
  },
  pressed: {
    opacity: 0.75
  },
  footer: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "flex-end",
    marginTop: spacing.md,
    paddingTop: spacing.sm
  },
  model: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xxs
  }
}));
