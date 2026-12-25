import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URI: z.string().min(1, "MONGO_URI is required"),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  // Comma-separated list of allowed frontend origins
  CLIENT_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
      JWT_ACCESS_EXPIRES: z.string().default("15m"),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(14),
  COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
   APP_URL: z.string().url().default("http://localhost:5173"), // frontend base URL, used in email links
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("Smart Tracker <no-reply@localhost>"),
  LLM_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com/v1beta/openai"),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  LLM_REASONING_EFFORT: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["minimal", "low", "medium", "high"]).optional(), 
  ),
  KHALTI_SECRET_KEY: z.string().optional(),
  KHALTI_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
    // How many reverse proxies sit in front of the API (0 locally). Set to 1 on most hosts.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
}).superRefine((v, ctx) => {
  if (v.NODE_ENV === "production") {
    for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "KHALTI_SECRET_KEY"]) {
      if (!v[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: `${key} is required in production` });
      }
    }
  }
},
);

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;