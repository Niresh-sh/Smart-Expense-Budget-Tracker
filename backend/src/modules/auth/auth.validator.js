import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Invalid email format");

const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "Password is too long (max 72 bytes)")
  .regex(/\d/, "Password must contain a number")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[^A-Za-z0-9]/, "Password must contain a special character");

const passwordsMatch = [
  (d) => d.password === d.confirmPassword,
  { message: "Passwords must match", path: ["confirmPassword"] },
];

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(60, "Name is too long"),
    email,
    password: passwordRule,
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .refine(...passwordsMatch);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(200),
});

const token = z.string().min(20).max(200);

export const verifyEmailSchema = z.object({ token });
export const emailOnlySchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    token,
    password: passwordRule,
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .refine(...passwordsMatch);

  export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(200),
    password: passwordRule, // the new password
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .refine(...passwordsMatch)
  .refine((d) => d.password !== d.currentPassword, {
    message: "The new password must be different from the current one",
    path: ["password"],
  });