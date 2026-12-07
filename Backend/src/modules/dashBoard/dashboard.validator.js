import { z } from "zod";
import { monthSchema } from "../../utils/validators.js";

export const dashboardQuerySchema = z.object({
  month: monthSchema.optional(), // defaults to the current month in Nepal time
  months: z.coerce.number().int().min(2).max(12).default(6), // trend length
});