import { afterAll, beforeAll, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { env } from "../../src/config/env.js";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { auth, createUser, loginAs, seedCategories } from "../helpers/factories.js";
import { Budget } from "../../src/modules/budgets/budget.model.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Payment } from "../../src/modules/billing/payment.model.js";
import { RecurringRule } from "../../src/modules/recurring/recurring.model.js";
import { Transaction } from "../../src/modules/transactions/transaction.model.js";
import { User } from "../../src/modules/users/user.model.js";

let app, food, A, B, a, b, catB, txB, budgetB, ruleB, noteB, goodTx;

beforeAll(async () => {
  app = await startTestApp();
  ({ food } = await seedCategories());
  A = await createUser();
  B = await createUser();
  a = await loginAs(app, A);
  b = await loginAs(app, B);

  catB = await Category.create({ user: B._id, name: "Secret", type: "expense" });
  txB = await Transaction.create({ user: B._id, type: "expense", amountPaisa: 99_900, category: catB._id, description: "B secret", date: new Date() });
  budgetB = await Budget.create({ user: B._id, category: catB._id, amountPaisa: 500_000 });
  ruleB = await RecurringRule.create({ user: B._id, type: "expense", amountPaisa: 1_000, category: catB._id, description: "B rule", frequency: "monthly", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date() });
  noteB = await Notification.create({ user: B._id, type: "system", title: "B note", message: "private" });
  await Payment.create({ user: B._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: "ACC-B-1", pidx: "accpidxb1234567890", status: "pending" });
  goodTx = { type: "expense", amountPaisa: 1_000, category: String(food._id), description: "test" };
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const v1 = (path) => `/api/v1${path}`;

describe("authentication is required", () => {
  const routes = [
    ["get", "/transactions"], ["post", "/transactions"], ["get", "/budgets"], ["get", "/dashboard"],
    ["get", "/notifications"], ["get", "/recurring"], ["get", "/categories"], ["get", "/ai/forecast"],
    ["get", "/billing/subscription"], ["get", "/users/me/export"], ["get", "/admin/stats"],
  ];
  it.each(routes)("%s %s without a token returns 401", async (method, path) => {
    expect((await api()[method](v1(path))).status).toBe(401);
  });
});

describe("users cannot touch each other's data", () => {
  it("transactions: read, edit and delete all look like 'not found'", async () => {
    expect((await api().get(v1(`/transactions/${txB._id}`)).set(auth(a))).status).toBe(404);
    expect((await api().patch(v1(`/transactions/${txB._id}`)).set(auth(a)).send({ amountPaisa: 1 })).status).toBe(404);
    expect((await api().delete(v1(`/transactions/${txB._id}`)).set(auth(a))).status).toBe(404);
    expect((await Transaction.findById(txB._id)).amountPaisa).toBe(99_900);
  });

  it("budgets", async () => {
    expect((await api().patch(v1(`/budgets/${budgetB._id}`)).set(auth(a)).send({ amountPaisa: 1 })).status).toBe(404);
    expect((await api().delete(v1(`/budgets/${budgetB._id}`)).set(auth(a))).status).toBe(404);
    expect((await Budget.findById(budgetB._id)).amountPaisa).toBe(500_000);
  });

  it("recurring rules", async () => {
    expect((await api().patch(v1(`/recurring/${ruleB._id}`)).set(auth(a)).send({ active: false })).status).toBe(404);
    expect((await api().delete(v1(`/recurring/${ruleB._id}`)).set(auth(a))).status).toBe(404);
    expect((await RecurringRule.findById(ruleB._id)).active).toBe(true);
  });

  it("notifications and custom categories", async () => {
    expect((await api().patch(v1(`/notifications/${noteB._id}/read`)).set(auth(a))).status).toBe(404);
    expect((await Notification.findById(noteB._id)).readAt).toBeNull();
    expect((await api().patch(v1(`/categories/${catB._id}`)).set(auth(a)).send({ name: "Hijacked" })).status).toBe(404);
    expect((await api().delete(v1(`/categories/${catB._id}`)).set(auth(a))).status).toBe(404);
  });

  it("another user's category cannot be used for a transaction or a budget", async () => {
    expect((await api().post(v1("/transactions")).set(auth(a)).send({ ...goodTx, category: String(catB._id) })).status).toBe(400);
    expect((await api().post(v1("/budgets")).set(auth(a)).send({ category: String(catB._id), amountPaisa: 1_000 })).status).toBe(400);
  });

  it("lists contain only the caller's own data", async () => {
    const tx = await api().get(v1("/transactions")).set(auth(a));
    expect(tx.status).toBe(200);
    expect(tx.text).not.toContain("B secret");
    const cats = await api().get(v1("/categories")).set(auth(a));
    expect(cats.text).not.toContain("Secret");
    const dash = await api().get(v1("/dashboard")).set(auth(a));
    expect(dash.body.data.summary.expensePaisa).toBe(0);
  });

  it("another user's payment reference and insights stay private", async () => {
    expect((await api().post(v1("/billing/verify")).set(auth(a)).send({ pidx: "accpidxb1234567890" })).status).toBe(404);
    const insight = await api().get(v1("/ai/insights?month=2026-11")).set(auth(a));
    expect(insight.body.data).toBeNull();
  });
});

describe("admin routes", () => {
  it("refuse a normal user", async () => {
    for (const path of ["/admin/stats", "/admin/users", "/admin/payments", "/admin/audit"]) {
      expect((await api().get(v1(path)).set(auth(a))).status).toBe(403);
    }
    const grant = await api().post(v1(`/admin/users/${A._id}/plan`)).set(auth(a)).send({ action: "grant", days: 365, reason: "free pro please" });
    expect(grant.status).toBe(403);
    expect((await User.findById(A._id)).plan.tier).toBe("free");
  });

  it("refuse a validly signed token that merely claims the admin role", async () => {
    const forged = jwt.sign({ role: "admin" }, env.JWT_ACCESS_SECRET, { algorithm: "HS256", issuer: "smart-tracker", subject: String(A._id), expiresIn: "5m" });
    expect((await api().get(v1("/admin/stats")).set({ Authorization: `Bearer ${forged}` })).status).toBe(403);
  });
});

describe("input validation", () => {
  it("rejects filter operators and unknown query parameters", async () => {
    expect((await api().get(v1("/transactions?type%5B%24ne%5D=x")).set(auth(a))).status).toBe(400);
    expect((await api().get(v1("/transactions?category%5B%24gt%5D=")).set(auth(a))).status).toBe(400);
    expect((await api().get(v1("/transactions?surprise=1")).set(auth(a))).status).toBe(400);
  });

  it("survives a regex bomb in the search box", async () => {
    const start = Date.now();
    const res = await api().get(v1(`/transactions?search=${encodeURIComponent("(a+)+$")}`)).set(auth(a));
    expect(res.status).toBe(200);
    expect(Date.now() - start).toBeLessThan(3000);
  });

  it("caps page size and whitelists sorting", async () => {
    expect((await api().get(v1("/transactions?limit=100000")).set(auth(a))).status).toBe(400);
    expect((await api().get(v1("/transactions?sortBy=passwordHash")).set(auth(a))).status).toBe(400);
  });

  it("rejects bad ids and bad amounts", async () => {
    expect((await api().get(v1("/transactions/not-an-id")).set(auth(a))).status).toBe(400);
    for (const amountPaisa of [450.5, -5, 0, "450", null]) {
      expect((await api().post(v1("/transactions")).set(auth(a)).send({ ...goodTx, amountPaisa })).status).toBe(400);
    }
  });

  it("will not let a client set the source to recurring", async () => {
    expect((await api().post(v1("/transactions")).set(auth(a)).send({ ...goodTx, source: "recurring" })).status).toBe(400);
  });

  it("answers malformed and oversized bodies without crashing", async () => {
    const bad = await api().post(v1("/transactions")).set(auth(a)).set("Content-Type", "application/json").send("{bad json");
    expect(bad.status).toBe(400);
    expect(bad.text).not.toContain("node_modules");
    const big = await api().post(v1("/transactions")).set(auth(a)).set("Content-Type", "application/json").send(JSON.stringify({ x: "a".repeat(200_000) }));
    expect(big.status).toBe(413);
  });

  it("ignores a client-supplied owner", async () => {
    const res = await api().post(v1("/transactions")).set(auth(a)).send({ ...goodTx, description: "mass assignment", user: String(B._id) });
    expect(res.status).toBe(201);
    expect((await Transaction.findById(res.body.data.id)).user.equals(A._id)).toBe(true);
  });
});

describe("token attacks", () => {
  const sign = (payload = { role: "user" }, { secret = env.JWT_ACCESS_SECRET, ...opts } = {}) =>
    jwt.sign(payload, secret, { algorithm: "HS256", issuer: "smart-tracker", expiresIn: "5m", subject: String(A._id), ...opts });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const withToken = (token) => api().get(v1("/transactions")).set({ Authorization: `Bearer ${token}` });

  it("refuses alg none, tampering, another secret, another algorithm and another issuer", async () => {
    const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: String(A._id), role: "admin", iss: "smart-tracker", exp: Math.floor(Date.now() / 1000) + 300 })}.`;
    expect((await withToken(none)).status).toBe(401);
    expect((await withToken(`${a.token.slice(0, -2)}xx`)).status).toBe(401);
    expect((await withToken(sign({ role: "admin" }, { secret: "x".repeat(40) }))).status).toBe(401);
    expect((await withToken(sign({ role: "user" }, { algorithm: "HS384" }))).status).toBe(401);
    expect((await withToken(sign({ role: "user" }, { issuer: "someone-else" }))).status).toBe(401);
  });

  it("tells a client when a token has expired, so it can refresh", async () => {
    const expired = jwt.sign({ role: "user", exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_ACCESS_SECRET, { algorithm: "HS256", issuer: "smart-tracker", subject: String(A._id) });
    const res = await withToken(expired);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("TOKEN_EXPIRED");
  });

  it("refuses valid tokens for users that do not exist or are disabled", async () => {
    const ghost = await withToken(sign({ role: "user" }, { subject: String(new mongoose.Types.ObjectId()) }));
    expect(ghost.status).toBe(401);
    const disabled = await createUser({ status: "disabled" });
    const res = await withToken(sign({ role: "user" }, { subject: String(disabled._id) }));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("ACCOUNT_INACTIVE");
  });

  it("requires the Bearer prefix", async () => {
    expect((await api().get(v1("/transactions")).set({ Authorization: a.token })).status).toBe(401);
  });
});

describe("information leaks", () => {
  it("never caches API responses and hides the framework", async () => {
    const res = await api().get(v1("/transactions")).set(auth(a));
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("answers unknown routes with a plain message only", async () => {
    const res = await api().get("/does-not-exist");
    expect(res.status).toBe(404);
    expect(Object.keys(res.body)).toEqual(["message"]);
  });

  it("answers an unknown payment reference and an unknown plan safely", async () => {
    expect((await api().post(v1("/billing/verify")).set(auth(a)).send({ pidx: "abcdefghij1234567890" })).status).toBe(404);
    expect((await api().post(v1("/billing/checkout")).set(auth(a)).send({ plan: "lifetime" })).status).toBe(400);
    expect((await api().post(v1("/billing/checkout")).set(auth(a)).send({ plan: "monthly" })).status).toBe(503); // payments are off in tests
  });

  it("keeps the health check public", async () => {
    const res = await api().get("/health");
    expect(res.status).toBe(200);
  });
});