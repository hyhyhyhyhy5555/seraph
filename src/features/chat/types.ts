import type { ChatAnswerStatus, ChatClarification, ChatManualOption, RagCitation } from "@/lib/api";

export type ChatMessage = {
  answerStatus?: ChatAnswerStatus;
  citations?: RagCitation[];
  resolvedModelAlias?: string;
  clarification?: ChatClarification;
  clarificationFailed?: boolean;
  id: string;
  role: "assistant" | "user";
  serverMessageId?: string;
  text: string;
};

export function chatManualLabel(option: ChatManualOption) {
  const name = option.modelName || option.title;
  const version = option.softwareVersion || option.versionLabel;
  return version && !name.includes(version) ? `${name} · ${version}` : name;
}
