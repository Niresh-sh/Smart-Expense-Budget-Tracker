import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { seedSystemCategories } from "../../src/modules/categories/category.seed.js";

// Must be set before the app is created: this file tests the production layout
process.env.WEB_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/web");

let app;
beforeAll(async () => {
  app = await startTestApp();
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const bearer = () => ({ Authorization: `Bearer ${process.env.JOBS_TOKEN}` });

describe("serving the frontend", () => {
  it("serves the app at the root and never caches the page itself", async () => {
    const res = await api().get("/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain('<div id="root">');
    expect(res.headers["cache-control"]).toContain("no-cache");
  });

  it("hands deep links to the React router", async () => {
    for (const p of ["/dashboard", "/transactions", "/billing/return?pidx=abc"]) {
      const res = await api().get(p);
      expect(res.status).toBe(200);
      expect(res.text).toContain('<div id="root">');
    }
  });

  it("caches hashed assets for a year", async () => {
    const res = await api().get("/assets/app-abc123.js");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("max-age=31536000");
    expect(res.headers["cache-control"]).toContain("immutable");
  });

  it("keeps the API, health and unknown writes out of the page fallback", async () => {
    const unknown = await api().get("/api/v1/nope");
    expect(unknown.status).toBe(404);
    expect(Object.keys(unknown.body)).toEqual(["message"]);
    expect((await api().post("/anything")).status).toBe(404);
    const health = await api().get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");
  });

  it("cannot be tricked into serving files outside the web folder", async () => {
    for (const p of ["/assets/..%2F..%2F..%2F..%2Fpackage.json", "/..%2F..%2F..%2Fpackage.json", "/.env"]) {
      const res = await api().get(p);
      expect(res.text).not.toMatch(/"dependencies"|MONGO_URI|JWT_ACCESS_SECRET/);
    }
  });

  it("sends the security headers", async () => {
    const res = await api().get("/");
    expect(res.headers["content-security-policy"]).toBeTruthy();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("marks payments as test mode when Khalti is in sandbox", async () => {
    const res = await api().get("/api/v1/billing/plans");
    expect(res.body.data[1].testMode).toBe(true);
  });
});

describe("system categories at start-up", () => {
  it("are created once, however often the server starts", async () => {
    expect(await seedSystemCategories()).toBe(15);
    await seedSystemCategories();
    expect(await Category.countDocuments({ user: null })).toBe(15);
    expect(await Category.countDocuments({ user: null, type: "income" })).toBe(5);
  });
});

describe("scheduled job endpoint", () => {
  it("refuses requests without the right token", async () => {
    expect((await api().post("/internal/jobs/plans")).status).toBe(403);
    expect((await api().post("/internal/jobs/plans").set({ Authorization: "Bearer wrong-token" })).status).toBe(403);
    expect((await api().post("/internal/jobs/plans").set({ Authorization: process.env.JOBS_TOKEN })).status).toBe(403);
  });

  it("runs a job and returns its result when asked to wait", async () => {
    const res = await api().post("/internal/jobs/plans?wait=1").set(bearer());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ job: "plans", result: { reminded: 0, ended: 0 } });
  });

  it("starts a job in the background by default", async () => {
    const res = await api().post("/internal/jobs/reconcile").set(bearer());
    expect(res.status).toBe(202);
    expect(res.body.status).toMatch(/started|already running/);
  });

  it("answers unknown jobs and other methods with 404", async () => {
    expect((await api().post("/internal/jobs/nope").set(bearer())).status).toBe(404);
    expect((await api().get("/internal/jobs/plans").set(bearer())).status).toBe(404);
  });

  it("reports the address it sees, to check the proxy setting", async () => {
    const res = await api().get("/internal/ip").set(bearer());
    expect(res.status).toBe(200);
    expect(typeof res.body.ip).toBe("string");
  });
});