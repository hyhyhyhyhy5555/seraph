import { z } from "zod";

import { env } from "./env";
import { groundedAnswerInstructions, groundedAnswerJsonSchema, parseGroundedAnswer } from "./groundedAnswer";
import { requireOllamaCloudDisabled } from "./localOllama";

const ollamaAnswerSchema = z.object({
  done: z.literal(true),
  done_reason: z.literal("stop"),
  message: z.object({ content: z.string() })
});

export async function generateLocalAnswer(prompt: string, evidenceCount: number) {
  if (!env.localGenerationModel) {
    throw new Error("LOCAL_GENERATION_MODEL is required for local answers.");
  }

  const origin = `http://127.0.0.1:${env.localGenerationPort}`;
  const signal = AbortSignal.timeout(env.localGenerationTimeoutMs);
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
        { role: "system", content: groundedAnswerInstructions },
        { role: "user", content: prompt }
      ],
      format: groundedAnswerJsonSchema,
      options: { temperature: 0, num_predict: 768 }
    })
  });

  if (!response.ok) {
    throw new Error(`Local generation returned HTTP ${response.status}.`);
  }
  const result = ollamaAnswerSchema.safeParse(await response.json());
  return result.success ? parseGroundedAnswer(result.data.message.content, evidenceCount) : null;
}
