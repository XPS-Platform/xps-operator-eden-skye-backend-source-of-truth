import { secrets } from "base44:runtime";

const ENDPOINT = "https://ai-gateway.vercel.sh/v1/chat/completions";

// Cheapest models first. A model that comes back empty is skipped, not retried forever.
const DEFAULT_CHAIN = ["openai/gpt-5-mini", "alibaba/qwen3.7-flash"];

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
        max_tokens: maxTokens,
      }),
    }).catch(() => null);

    if (!response?.ok) continue;

    const data = await response.json().catch(() => null);
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim()) return text.trim();
  }

  return null;
}