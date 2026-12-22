import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";

export const llmConfigured = Boolean(env.LLM_API_KEY && env.LLM_MODEL);

// Any OpenAI-compatible provider works: Gemini, Groq, OpenRouter, ...
export async function chat({ system, user, maxTokens = 1500, temperature = 0.2, timeoutMs = env.LLM_TIMEOUT_MS }) {
  if (!llmConfigured) throw new AppError("LLM is not configured", 503, "LLM_NOT_CONFIGURED");

  const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.LLM_API_KEY}` },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        max_tokens: maxTokens, // generous: "thinking" models spend part of it reasoning
        temperature,
        ...(env.LLM_REASONING_EFFORT && { reasoning_effort: env.LLM_REASONING_EFFORT }),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      // Status only: never log headers, and keep any error body short
      const body = (await res.text()).slice(0, 200);
      logger.warn({ status: res.status, body }, "LLM request failed");
      throw new AppError("The AI service is unavailable right now", res.status === 429 ? 429 : 502, "LLM_FAILED");
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new AppError("The AI service returned an empty answer", 502, "LLM_EMPTY");
    return text;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err.name === "AbortError") throw new AppError("The AI service timed out", 504, "LLM_TIMEOUT");
    throw new AppError("The AI service is unavailable right now", 502, "LLM_FAILED");
  } finally {
    clearTimeout(timer);
  }
}