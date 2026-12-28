import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { auth, cookieFrom, createUser, daysLeft, loginAs, seedCategories } from "../helpers/factories.js";
import { AuditLog } from "../../src/modules/admin/audit.model.js";
import { Payment } from "../../src/modules/billing/payment.model.js";
import { RefreshToken } from "../../src/modules/auth/refreshToken.model.js";
import { User } from "../../src/modules/users/user.model.js";

let app, admin, boss;
beforeAll(async () => {
  app = await startTestApp();
  await clearDb();
  await seedCategories();
  admin = await createUser({ role: "admin" });
  boss = await loginAs(app, admin);
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const get = (path, s = boss) => api().get(`/api/v1${path}`).set(auth(s));
const send = (method, path, body, s = boss) => api()[method](`/api/v1${path}`).set(auth(s)).send(body);

describe("overview and users", () => {
  it("returns the statistics", async () => {
    const res = await get("/admin/stats");
    expect(res.status).toBe(200);
    expect(res.body.data.users.total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.revenue).toHaveProperty("last30DaysPaisa");
  });

  it("searches users as plain text and filters them", async () => {
    const target = await createUser();
    const found = await get(`/admin/users?search=${encodeURIComponent(target.email)}`);
    expect(found.body.data.total).toBe(1);
    expect(found.body.data.items[0].email).toBe(target.email);
    expect(found.text).not.toMatch(/passwordHash/);
    const bomb = await get(`/admin/users?search=${encodeURIComponent("(a+)+$")}`);
    expect(bomb.status).toBe(200);
    expect(bomb.body.data.total).toBe(0);
    expect((await get("/admin/users?plan=enterprise")).status).toBe(400);
  });

  it("shows one user with usage, payments and history", async () => {
    const target = await createUser();
    const res = await get(`/admin/users/${target._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ user: { email: target.email, tier: "free" }, subscription: { tier: "free" } });
    expect((await get("/admin/users/not-an-id")).status).toBe(400);
  });
});

describe("disabling accounts", () => {
  it("requires a reason", async () => {
    const target = await createUser();
    const res = await send("patch", `/admin/users/${target._id}/status`, { status: "disabled", reason: "x" });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.path)).toContain("reason");
    expect((await User.findById(target._id)).status).toBe("active");
  });

  it("cuts access at once: the token, the refresh token and the login", async () => {
    const target = await createUser();
    const s = await loginAs(app, target);
    expect((await get("/transactions", s)).status).toBe(200); // primes the account-status cache

    const res = await send("patch", `/admin/users/${target._id}/status`, { status: "disabled", reason: "testing a disable" });
    expect(res.status).toBe(200);
    const blocked = await get("/transactions", s);
    expect(blocked.status).toBe(401);
    expect(blocked.body.code).toBe("ACCOUNT_INACTIVE");
    expect((await api().post("/api/v1/auth/refresh").set("Cookie", s.cookie)).status).toBe(401);
    expect(await RefreshToken.countDocuments({ user: target._id, revokedAt: null })).toBe(0);
    expect((await api().post("/api/v1/auth/login").send({ email: target.email, password: "Test#Pass123" })).status).toBe(403);

    await send("patch", `/admin/users/${target._id}/status`, { status: "active", reason: "testing an enable" });
    expect((await api().post("/api/v1/auth/login").send({ email: target.email, password: "Test#Pass123" })).status).toBe(200);
  });

  it("protects admins, including the one making the request", async () => {
    const other = await createUser({ role: "admin" });
    expect((await send("patch", `/admin/users/${admin._id}/status`, { status: "disabled", reason: "testing self" })).status).toBe(400);
    expect((await send("patch", `/admin/users/${other._id}/status`, { status: "disabled", reason: "testing admin" })).status).toBe(403);
  });
});

describe("granting and revoking Pro", () => {
  it("adds days, stacks them, and ends the plan", async () => {
    const target = await createUser();
    const grant = (days) => send("post", `/admin/users/${target._id}/plan`, { action: "grant", days, reason: "support gift" });
    expect((await grant(30)).status).toBe(200);
    expect(await daysLeft(target)).toBe(30);
    await grant(30);
    expect(await daysLeft(target)).toBe(60);
    const revoke = await send("post", `/admin/users/${target._id}/plan`, { action: "revoke", reason: "testing a revoke" });
    expect(revoke.body.data.user.tier).toBe("free");
    expect(await daysLeft(target)).toBeNull();
  });

  it("validates the request", async () => {
    const target = await createUser();
    const plan = (body) => send("post", `/admin/users/${target._id}/plan`, body);
    expect((await plan({ action: "grant", days: 0, reason: "support gift" })).status).toBe(400);
    expect((await plan({ action: "grant", days: 400, reason: "support gift" })).status).toBe(400);
    expect((await plan({ action: "grant", days: 30, reason: "no" })).status).toBe(400);
    expect((await plan({ action: "upgrade", reason: "support gift" })).status).toBe(400);
  });
});

describe("payments needing attention", () => {
  const review = async (status = "review") => {
    const u = await createUser();
    return Payment.create({ user: u._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `AD-${Date.now()}-${Math.random()}`, pidx: `ad${Date.now()}${Math.floor(Math.random() * 1e6)}`, status });
  };

  it("queues review payments until someone resolves them, once", async () => {
    const p = await review();
    const queue = await get("/admin/payments?status=attention");
    expect(queue.body.data.items.map((i) => i.id)).toContain(String(p._id));

    const resolve = (note) => send("post", `/admin/payments/${p._id}/resolve`, { note });
    expect((await resolve("ok")).status).toBe(400); // the note is too short
    expect((await resolve("checked in Khalti, all fine")).status).toBe(200);
    expect((await resolve("checked again please")).status).toBe(400);
    const after = await get("/admin/payments?status=attention");
    expect(after.body.data.items.map((i) => i.id)).not.toContain(String(p._id));
  });

  it("only rechecks payments that are pending or in review", async () => {
    const done = await review("completed");
    expect((await send("post", `/admin/payments/${done._id}/recheck`, {})).status).toBe(400);
  });
});

describe("the audit log", () => {
  it("records every action with who, whom and why", async () => {
    const target = await createUser();
    await send("post", `/admin/users/${target._id}/plan`, { action: "grant", days: 7, reason: "audit test reason" });
    const log = await get("/admin/audit");
    const entry = log.body.data.items.find((e) => e.reason === "audit test reason");
    expect(entry).toMatchObject({ action: "plan.grant", admin: admin.email, target: target.email });
    expect((await AuditLog.countDocuments({ reason: "audit test reason" }))).toBe(1);
  });

  it("offers no way to change or delete entries", async () => {
    expect((await api().delete("/api/v1/admin/audit").set(auth(boss))).status).toBe(404);
    expect((await api().patch("/api/v1/admin/audit").set(auth(boss)).send({})).status).toBe(404);
  });
});

describe("losing the admin role", () => {
  it("takes effect on the very next request", async () => {
    const temp = await createUser({ role: "admin" });
    const s = await loginAs(app, temp);
    expect((await get("/admin/stats", s)).status).toBe(200);
    await User.updateOne({ _id: temp._id }, { role: "user" }); // the token still says admin
    expect((await get("/admin/stats", s)).status).toBe(403);
  });
});