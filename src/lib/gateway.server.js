import { secrets } from "base44:runtime";

const ENDPOINT = "https://ai-gateway.vercel.sh/v1/chat/completions";

// Best model first — it runs on the owner's own OpenAI credits through the gateway — then
// a cheap model, then the free one as a safety net. A model that comes back empty is
// skipped, not retried forever. Reasoning models spend budget before they answer, so they
// get a larger token floor.
const DEFAULT_CHAIN = ["openai/gpt-6.3-astra", "openai/gpt-5-mini", "nvidia/nemotron-3.5-lightning-free"];
const FREE_MODEL_FLOOR = 900;
const REASONING_FLOOR = 1200;

export const gatewayConfigured = () => Boolean(secrets.get("AI_GATEWAY_API_KEY"));

// Low-power calls only: page summaries, short rewrites, classification. Returns null
// when the gateway is unset or refuses, so the caller can fall back to InvokeLLM.
// Set AI_GATEWAY_MODEL to pin a different model without touching code.
export async function quickLLM({ prompt, system, maxTokens = 600 }) {
  const key = secrets.get("AI_GATEWAY_API_KEY");
  if (!key) return null;

  const chain = [...new Set([secrets.get("AI_GATEWAY_MODEL"), ...DEFAULT_CHAIN].filter(Boolean))];

  for (const model of chain) {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: "system", content: system }] : []),
          { role: "user", content: prompt },
        ],
        max_tokens: model.endsWith("-free")
          ? Math.max(maxTokens, FREE_MODEL_FLOOR)
          : model.startsWith("openai/gpt-6")
            ? Math.max(maxTokens, REASONING_FLOOR)
            : maxTokens,
      }),
    }).catch(() => null);

    if (!response?.ok) continue;

    const data = await response.json().catch(() => null);
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim()) return text.trim();
  }

  return null;
}