import type { StyleProp, ViewStyle } from "react-native";

import { Button, Text } from "@/components/ui";
import { savedManualKey, type SavedManual } from "@/lib/savedManuals";

import { useSavedManuals } from "./useSavedManuals";

export function ManualSaveButton({ manual, style }: { manual: SavedManual; style?: StyleProp<ViewStyle> }) {
  const { state, saving, writeError, update, retry } = useSavedManuals();
  const saved = state.phase === "ready" && state.manuals.some((item) => savedManualKey(item) === savedManualKey(manual));
  const saveLabel = manual.revisionId ? "이 판본 저장" : "내 설명서에 저장";
  const removeLabel = manual.revisionId ? "저장한 판본 삭제" : "내 설명서에서 삭제";

  return (
    <>
      <Button
        label={state.phase === "failed" ? "저장 상태 다시 확인" : saved ? removeLabel : saveLabel}
        leadingIcon={saved ? "bookmark" : "bookmark-outline"}
        variant="secondary"
        style={style}
        disabled={state.phase === "loading"}
        loading={saving}
        onPress={() => state.phase === "failed" ? retry() : void update(manual, !saved)}
      />
      {writeError ? <Text accessibilityRole="alert" color="danger">저장 내역을 변경하지 못했어요. 다시 시도해 주세요.</Text> : null}
    </>
  );
}
