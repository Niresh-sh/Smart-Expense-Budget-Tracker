import fs from "node:fs";
import path from "node:path";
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
import internalRouter from "./modules/internal/internal.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Never change this to "extended": it turns ?a[$ne]=x into a nested object (a NoSQL injection path)
  app.set("query parser", "simple");
  if (env.TRUST_PROXY_HOPS > 0) app.set("trust proxy", env.TRUST_PROXY_HOPS);

  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/health" } }));
  app.use(helmet());
  app.use(["/api", "/internal"], (req, res, next) => {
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
  app.use("/api", globalLimiter); // not on the web pages: many people share one mobile-network address
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/health", (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? "ok" : "degraded", uptime: process.uptime() });
  });

  app.use("/internal", internalRouter);
  app.use("/api/v1", apiRouter);

  // Production serves the built React app from the same address as the API
  if (env.WEB_DIST) {
    const dist = path.resolve(env.WEB_DIST);
    if (!fs.existsSync(path.join(dist, "index.html"))) {
      throw new Error(`WEB_DIST is set, but ${dist} has no index.html. Build the frontend first.`);
    }
    app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y" })); // file names contain a hash
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    // Every other page address belongs to the React router. The API, health and internal paths are excluded.
    app.get(/^\/(?!api(?:\/|$)|internal(?:\/|$)|health$).*/, (req, res) => {
      res.set("Cache-Control", "no-cache");
      res.sendFile(path.join(dist, "index.html"));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}