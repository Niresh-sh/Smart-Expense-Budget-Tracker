import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

// Defense in depth against NoSQL injection: operators like $ne that arrive
// inside filter values are neutralized instead of being executed.
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

export async function connectDB() {
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  logger.info("MongoDB connected");
}

export async function disconnectDB() {
  await mongoose.disconnect();
  logger.info("MongoDB disconnected");
}