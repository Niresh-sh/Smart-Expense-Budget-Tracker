import { z } from "zod";
import { objectId } from "../../utils/validators.js";

const MAX_PAISA = 10_000_000_000; // Rs 100 million, a sanity cap

// Accepts "2026-12-04" or "2026-12-04T10:30:00Z", turns it into a Date
const dateField = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform((s) => new Date(s));

export const transactionFields = z.object({
  type: z.enum(["income", "expense"]),
  amountPaisa: z.number().int("Amount must be a whole number of paisa").positive().max(MAX_PAISA),
  category: objectId,
  description: z.string().trim().min(1, "Description is required").max(120),
  date: dateField.optional(), // defaults to now
});

export const createTransactionSchema = transactionFields.extend({
  source: z.enum(["manual", "ai"]).default("manual"), // "recurring" can only be set by the worker
});

export const updateTransactionSchema = transactionFields
  .partial()
  .refine((d) => Object.keys(d).length > 0, "Provide at least one field to update");

export const listTransactionsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["income", "expense"]).optional(),
  category: objectId.optional(),
  from: dateField.optional(), // inclusive
  to: dateField.optional(),   // exclusive
  search: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(["date", "amountPaisa", "createdAt"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
});