import { z } from "zod";
import { objectId } from "../../utils/validators.js";
import { dateOnlyToNpt } from "../../utils/month.js";

const MAX_PAISA = 10_000_000_000;
const amount = z.number().int("Amount must be a whole number of paisa").positive().max(MAX_PAISA);
const dateOnly = z.iso.date().transform(dateOnlyToNpt); // "2026-12-15" only, no times

export const createRuleSchema = z
  .object({
    type: z.enum(["income", "expense"]),
    amountPaisa: amount,
    category: objectId,
    description: z.string().trim().min(1, "Description is required").max(120),
    frequency: z.enum(["weekly", "monthly"]),
    startDate: dateOnly,
    endDate: dateOnly.optional(),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  });

// Frequency, type and start date are fixed. To change them, delete the rule and create a new one.
export const updateRuleSchema = z
  .object({
    amountPaisa: amount.optional(),
    category: objectId.optional(),
    description: z.string().trim().min(1).max(120).optional(),
    endDate: dateOnly.nullable().optional(), // null removes the end date
    active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Provide at least one field to update");