import { z } from "zod";

import { env } from "./env";
import { groundedAnswerInstructions, groundedAnswerJsonSchema, readGroundedAnswer } from "./groundedAnswer";
import { requireOllamaCloudDisabled } from "./localOllama";

const ollamaAnswerSchema = z.object({
  done: z.literal(true),
  done_reason: z.literal("stop"),
  message: z.object({ content: z.string() })
});
const localAnswerInstructions = [
  groundedAnswerInstructions,
  "previousQuestion이 있으면 생략된 대상이나 기능을 파악하는 데만 참고하고, 발췌문을 근거로 현재 question의 언어로 답하세요.",
  "질문에 직접 답하는 설명서 문장을 찾아 필요한 사실이 전부 들어간 완전한 문장으로 답하세요. 메뉴는 최종 항목까지 경로를, 호환되는 단자가 여럿이면 각 단자의 이름을 모두 적으세요."
].join(" ");

export async function generateLocalAnswer(prompt: string, evidenceCount: number, primaryOnlyPrompt?: string) {
  if (!env.localGenerationModel) {
    throw new Error("LOCAL_GENERATION_MODEL is required for local answers.");
  }

  const origin = `http://127.0.0.1:${env.localGenerationPort}`;
  const signal = AbortSignal.timeout(env.localGenerationTimeoutMs);

  async function requestAnswer(message: string, sourceCount: number) {
    await requireOllamaCloudDisabled(origin, signal);
    const response = await fetch(`${origin}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal,
      body: JSON.stringify({
        model: env.localGenerationModel,
        stream: false,
        think: false,
        messages: [
          { role: "system", content: localAnswerInstructions },
          { role: "user", content: message }
        ],
        format: groundedAnswerJsonSchema,
        options: { temperature: 0, num_predict: 768 }
      })
    });

    if (!response.ok) {
      throw new Error(`Local generation returned HTTP ${response.status}.`);
    }
    const result = ollamaAnswerSchema.safeParse(await response.json());
    return result.success ? readGroundedAnswer(result.data.message.content, sourceCount) : null;
  }

  const result = await requestAnswer(prompt, evidenceCount);
  if (result?.status === "answered") {
    return { answer: result.answer, citationIndexes: result.citationIndexes };
  }
  if (result?.status !== "insufficient_evidence" || !primaryOnlyPrompt || signal.aborted) return null;

  try {
    const focused = await requestAnswer(primaryOnlyPrompt, 1);
    return focused?.status === "answered"
      ? { answer: focused.answer, citationIndexes: focused.citationIndexes, usedPrimaryOnly: true as const }
      : null;
  } catch {
    return null;
  }
}
