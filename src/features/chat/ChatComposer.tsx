import { Platform, StyleSheet, View } from "react-native";

import { IconButton, Text, TextField } from "@/components/ui";
import { spacing } from "@/theme/tokens";

type ChatComposerProps = {
  disabled: boolean;
  busyLabel?: string;
  short: boolean;
  onChangeText: (value: string) => void;
  onSend: () => void;
  value: string;
};

export function ChatComposer({ disabled, busyLabel, short, onChangeText, onSend, value }: ChatComposerProps) {
  const canSend = value.trim().length > 0 && !disabled;

  return (
    <View style={styles.container}>
      <TextField
        accessibilityLabel="설명서에 대해 질문하기"
        accessibilityHint={short ? "중요한 내용은 설명서 원문도 확인해 주세요." : undefined}
        endAdornment={
          <IconButton
            accessibilityLabel={disabled ? busyLabel ?? "답변 생성 중" : "메시지 전송"}
            disabled={!canSend}
            icon="arrow-up"
            onPress={onSend}
            variant="primary"
          />
        }
        multiline
        style={short && styles.shortInput}
        onChangeText={onChangeText}
        onSubmitEditing={canSend ? onSend : undefined}
        placeholder="제품이나 증상을 물어보세요"
        returnKeyType="send"
        submitBehavior={Platform.OS === "web" ? undefined : "blurAndSubmit"}
        value={value}
      />
      {busyLabel || !short ? (
        <Text variant="caption" color="textTertiary" style={styles.hint}>
          {busyLabel ?? "중요한 내용은 설명서 원문도 확인해 주세요."}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shortInput: { maxHeight: 60, paddingTop: spacing.xxs },
  container: {
    gap: spacing.xs,
    paddingTop: spacing.xs
  },
  hint: {
    paddingHorizontal: spacing.xxs,
    textAlign: "center"
  }
});
