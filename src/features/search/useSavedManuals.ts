import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { listSavedManuals, setSavedManual, type SavedManual } from "@/lib/savedManuals";

type SavedState = { phase: "loading" | "failed" } | { phase: "ready"; manuals: SavedManual[] };

export function useSavedManuals() {
  const [state, setState] = useState<SavedState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState(false);
  const pending = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setState({ phase: "loading" });
    setWriteError(false);
    void listSavedManuals().then(
      (manuals) => { if (active) setState({ phase: "ready", manuals }); },
      () => { if (active) setState({ phase: "failed" }); }
    );
    return () => { active = false; };
  }, [attempt]));

  async function update(manual: SavedManual, saved: boolean) {
    if (state.phase !== "ready" || pending.current) return;
    pending.current = true;
    setSaving(true);
    setWriteError(false);
    try {
      setState({ phase: "ready", manuals: await setSavedManual(manual, saved) });
    } catch {
      setWriteError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { state, saving, writeError, update, retry: () => setAttempt((current) => current + 1) };
}
