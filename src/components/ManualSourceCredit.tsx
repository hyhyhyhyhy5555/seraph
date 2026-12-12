import { StyleSheet, View } from "react-native";

import { Button, Text } from "@/components/ui";
import type { ManualAttribution } from "@/lib/api";
import { createThemedStyles } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

type ManualSourceCreditProps = {
  attribution?: ManualAttribution | null;
  onOpen: (url: string) => Promise<void>;
};

export function ManualSourceCredit({ attribution, onOpen }: ManualSourceCreditProps) {
  const styles = useStyles();
  if (!attribution) return null;

  const { creator, licenseName, licenseUrl, notice } = attribution;
  const hasLicenseLink = /^https:\/\/[^/?#\s\\]+(?:[/?#][^\s\\]*)?$/i.test(licenseUrl);

  return (
    <View style={styles.credit}>
      <Text variant="label" color="textSecondary">{`제작자 ${creator}`}</Text>
      {notice ? <Text variant="caption" color="textSecondary">{notice}</Text> : null}
      {hasLicenseLink ? (
        <Button
          label={licenseName}
          accessibilityLabel={`${licenseName} 라이선스 열기`}
          size="sm"
          variant="link"
          trailingIcon="open-outline"
          style={styles.link}
          onPress={() => void onOpen(licenseUrl)}
        />
      ) : <Text variant="caption" color="textSecondary">{licenseName}</Text>}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  credit: { borderTopColor: colors.border, borderTopWidth: 1, gap: spacing.xxs, paddingTop: spacing.sm },
  link: { alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 0 }
}));
