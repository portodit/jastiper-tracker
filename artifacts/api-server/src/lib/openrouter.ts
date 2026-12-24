const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

export const DEFAULT_SEARCH_MODEL =
  process.env.SEARCH_JASTIPER_MODEL || "openai/gpt-4o";

// Hanya model yang benar-benar tersedia di OpenRouter untuk key ini (diuji 2026-12-17).
export const SEARCH_MODEL_OPTIONS = [
  { id: "openai/gpt-4o", label: "GPT-4o (default)" },
  { id: "x-ai/grok-4.3", label: "Grok 4.3" },
  { id: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6" },
  { id: "anthropic/claude-opus-4.6", label: "Claude Opus 4.6" },
  { id: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
  { id: "deepseek/deepseek-chat", label: "DeepSeek Chat" },
  { id: "qwen/qwen3-235b-a22b-2507", label: "Qwen3 235B" },
  { id: "mistralai/mistral-large-2512", label: "Mistral Large" },
];

export async function chatCompletion(
  prompt: string,
  options?: { model?: string; temperature?: number; maxTokens?: number },
): Promise<string | null> {
  if (!OPENROUTER_API_KEY) return null;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:8083",
      "X-Title": "Jastiper Tracker",
    },
    body: JSON.stringify({
      model: options?.model || DEFAULT_SEARCH_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: options?.temperature ?? 0.9,
      max_tokens: options?.maxTokens ?? 400,
    }),
  });

  if (!res.ok) {
    console.error("OpenRouter error:", res.status, await res.text());
    return null;
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  return content ? content : null;
}
