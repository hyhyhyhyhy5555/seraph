import { z } from "zod";

const localStatusSchema = z.object({ cloud: z.object({ disabled: z.literal(true) }) });

export async function requireOllamaCloudDisabled(origin: string, signal: AbortSignal) {
  const response = await fetch(`${origin}/api/status`, { redirect: "error", signal });
  if (!response.ok || !localStatusSchema.safeParse(await response.json()).success) {
    throw new Error("Disable Ollama cloud and use a version that reports local-only status.");
  }
}
