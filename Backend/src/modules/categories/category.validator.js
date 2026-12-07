import { z } from "zod";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must look like #1a2b3c");

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(50),
  type: z.enum(["income", "expense"]),
  color: color.optional(),
});

// Type can't change after creation: transactions already rely on it
export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(50).optional(),
    color: color.optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Provide at least one field to update");