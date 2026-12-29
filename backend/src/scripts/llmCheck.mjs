import { env } from "../config/env.js";
import { chat, llmConfigured } from "../providers/llm/index.js";

console.log({
  configured: llmConfigured,
  hasKey: Boolean(env.LLM_API_KEY),
  keyLength: env.LLM_API_KEY?.length ?? 0, // the key itself is never printed
  model: env.LLM_MODEL ?? null,
  baseUrl: env.LLM_BASE_URL,
  reasoningEffort: env.LLM_REASONING_EFFORT ?? null,
});

if (!llmConfigured) {
  console.log("Not configured: a key and a model are both required.");
  process.exit(1);
}

try {
  const text = await chat({ system: "Reply with one short word.", user: "Say OK." });
  console.log("LLM replied:", JSON.stringify(text));
} catch (err) {
  console.log("LLM error:", { status: err.status, code: err.code, message: err.message });
}
process.exit(0);