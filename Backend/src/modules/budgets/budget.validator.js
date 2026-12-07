import { z } from "zod";
import { objectId, monthSchema } from "../../utils/validators.js";

const MAX_PAISA = 10_000_000_000;
const amount = z.number().int("Amount must be a whole number of paisa").positive().max(MAX_PAISA);

export const createBudgetSchema = z.object({
  category: objectId,
  amountPaisa: amount,
});

// Only the amount can change. To budget a different category, create a new budget.
export const updateBudgetSchema = z.object({ amountPaisa: amount });

export const statusQuerySchema = z.object({ month: monthSchema.optional() });