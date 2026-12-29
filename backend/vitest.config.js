import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    globalSetup: ["./tests/globalSetup.js"],
    environment: "node",
    pool: "forks",
    fileParallelism: false, // one file at a time: simple, and no clashes between databases
    testTimeout: 30_000,
    hookTimeout: 300_000, // the very first run downloads MongoDB
    env: {
      NODE_ENV: "test",
      PORT: "5999",
      MONGO_URI: "mongodb://127.0.0.1:1/never-used", // a dead address: tests connect to their own database
      JWT_ACCESS_SECRET: "test-secret-test-secret-test-secret-1234567890",
      CLIENT_ORIGINS: "http://localhost:5173",
      APP_URL: "http://localhost:5173",
      TRUST_PROXY_HOPS: "0",
      // Blank on purpose: the .env file must never switch on real email, payments or AI in tests
      SMTP_HOST: "",
      SMTP_USER: "",
      SMTP_PASS: "",
      LLM_API_KEY: "",
      LLM_MODEL: "",
      LLM_REASONING_EFFORT: "",
      KHALTI_SECRET_KEY: "",
      BREVO_API_KEY: "",
      JOBS_TOKEN: "test-jobs-token-0123456789-0123456789-abcdef",
    },
  },
}); 