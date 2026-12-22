import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/AppError.js";
import { llmConfigured } from "../../providers/llm/index.js";
import { todayNptString } from "../../utils/month.js";
import { listCategories } from "../categories/category.service.js";
import { parseWithLLM } from "./parse.llm.js";
import { countAmounts, extractDate, parseWithRules } from "./parse.rules.js";

export async function parseTransaction(userId, text) {
  const today = todayNptString();

  // One sentence = one transaction. Refuse several amounts instead of guessing.
  // This check runs before both the AI and the rule parser.
  if (countAmounts(extractDate(text, today).rest) > 1) {
    throw new AppError(
      'I found more than one amount. Please add one transaction at a time, for example "lunch 500".',
      422,
      "PARSE_MULTIPLE",
    );
  }

  const categories = await listCategories(userId); // system defaults plus this user's own
  if (llmConfigured) {
    try {
      return await parseWithLLM(text, categories, today);
    } catch (err) {
      logger.warn({ code: err.code, message: err.message }, "AI parse failed, using rules");
    }
  }
  return parseWithRules(text, categories, today);
}