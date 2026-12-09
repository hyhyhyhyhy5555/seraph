import type { ChatAnswerStatus, RagCitation } from "@/lib/api";

export type ChatMessage = {
  answerStatus?: ChatAnswerStatus;
  citations?: RagCitation[];
  id: string;
  role: "assistant" | "user";
  text: string;
};
