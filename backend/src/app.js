import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { notFound, errorHandler } from "./middleware/error.js";
import apiRouter from "./routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.TRUST_PROXY_HOPS > 0) app.set("trust proxy", env.TRUST_PROXY_HOPS);
    // Never change this to "extended": it turns ?a[$ne]=x into a nested object (a NoSQL injection path)
  app.set("query parser", "simple");

  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store"); // financial data must never sit in a browser or proxy cache
    next();
  });
  app.use(
    cors({
      origin: env.CLIENT_ORIGINS,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    }),
  );
  app.use(globalLimiter);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/health", (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res
      .status(dbUp ? 200 : 503)
      .json({ status: dbUp ? "ok" : "degraded", uptime: process.uptime() });
  });

  app.use("/api/v1", apiRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
