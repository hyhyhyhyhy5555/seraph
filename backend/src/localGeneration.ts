import { z } from "zod";

import { env } from "./env";
import { groundedAnswerInstructions, groundedAnswerJsonSchema, parseGroundedAnswer } from "./groundedAnswer";

const ollamaAnswerSchema = z.object({
  done: z.literal(true),
  done_reason: z.literal("stop"),
  message: z.object({ content: z.string() })
});

export async function generateLocalAnswer(prompt: string, evidenceCount: number) {
  if (!env.localGenerationModel) {
    throw new Error("LOCAL_GENERATION_MODEL is required for local answers.");
  }

  const response = await fetch(`http://127.0.0.1:${env.localGenerationPort}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(env.localGenerationTimeoutMs),
    body: JSON.stringify({
      model: env.localGenerationModel,
      stream: false,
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
