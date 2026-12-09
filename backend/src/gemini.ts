import { env } from "./env";
import { groundedAnswerInstructions, groundedAnswerJsonSchema, parseGroundedAnswer } from "./groundedAnswer";

async function createClient() {
  const { GoogleGenAI } = await import("@google/genai");
  return new GoogleGenAI({ apiKey: env.geminiApiKey });
}

let clientPromise: ReturnType<typeof createClient> | null = null;

async function getClient() {
  if (!env.geminiApiKey) {
    throw new Error("GEMINI_API_KEY is required to generate answers.");
  }

  clientPromise ??= createClient();
  return clientPromise;
}

export function isGenerationConfigured() {
  return Boolean(env.geminiApiKey);
}

export async function generateGroundedAnswer(prompt: string, evidenceCount: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.geminiRequestTimeoutMs);

  try {
    const client = await getClient();
    const response = await client.models.generateContent({
      model: env.geminiGenerationModel,
      contents: prompt,
      config: {
        abortSignal: controller.signal,
        systemInstruction: groundedAnswerInstructions,
        responseMimeType: "application/json",
        responseJsonSchema: groundedAnswerJsonSchema,
        temperature: 0.1,
        maxOutputTokens: env.geminiMaxOutputTokens
      }
    });

    if (response.candidates?.[0]?.finishReason === "MAX_TOKENS" || !response.text) {
      return null;
    }

    return parseGroundedAnswer(response.text, evidenceCount);
  } finally {
    clearTimeout(timeout);
  }
}
