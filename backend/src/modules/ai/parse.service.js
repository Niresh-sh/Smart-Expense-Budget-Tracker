import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { llmConfigured } from "../../providers/llm/index.js";
import { todayNptString } from "../../utils/month.js";
import { getPlan, consumeUsage, refundUsage } from "../billing/plan.service.js";
import { listCategories } from "../categories/category.service.js";
import { parseWithLLM } from "./parse.llm.js";
import { countAmounts, extractDate, parseWithRules } from "./parse.rules.js";

export async function parseTransaction(userId, text) {
  const today = todayNptString();

  // One sentence = one transaction. Refuse several amounts instead of guessing.
  if (countAmounts(extractDate(text, today).rest) > 1) {
    throw new AppError(
      'I found more than one amount. Please add one transaction at a time, for example "lunch 500".',
      422,
      "PARSE_MULTIPLE",
    );
  }

  const categories = await listCategories(userId);
  let limitHit = false;

  if (llmConfigured) {
    const { limits } = await getPlan(userId);
    if (await consumeUsage(userId, "ai_parse", today, limits.aiParsesPerDay)) {
      try {
        return await parseWithLLM(text, categories, today);
      } catch (err) {
        await refundUsage(userId, "ai_parse", today); // a failed AI call doesn't use up the quota
        logger.warn({ code: err.code, message: err.message }, "AI parse failed, using rules");
      }
    } else {
      limitHit = true;
    }
  }

  // The rule parser is free, so it is never limited
  const result = parseWithRules(text, categories, today);
  if (limitHit) result.warnings.push("You've used today's AI quick-add limit, so I used simple rules.");
  return result;
}