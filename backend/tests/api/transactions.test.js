import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp } from "../helpers/app.js";
import { auth, createUser, fillTransactions, insertTx, loginAs, makePro, seedCategories } from "../helpers/factories.js";
import { Transaction } from "../../src/modules/transactions/transaction.model.js";

let app, food, transport, salary;
beforeAll(async () => {
  app = await startTestApp();
  await clearDb();
  ({ food, transport, salary } = await seedCategories());
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const post = (s, body) => api().post("/api/v1/transactions").set(auth(s)).send(body);
const base = (over = {}) => ({ type: "expense", amountPaisa: 45_000, category: String(food._id), description: "Lunch", date: "2026-12-10T12:00:00+05:45", ...over });

describe("creating, editing and deleting", () => {
  it("stores whole paisa and returns the category", async () => {
    const s = await loginAs(app, await createUser());
    const res = await post(s, base());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ amountPaisa: 45_000, source: "manual", type: "expense" });
    expect(res.body.data.category.name).toBe("Food & Dining");
    expect(Number.isInteger((await Transaction.findById(res.body.data.id)).amountPaisa)).toBe(true);
  });

  it("accepts source ai (quick add) and nothing else", async () => {
    const s = await loginAs(app, await createUser());
    const ok = await post(s, base({ source: "ai" }));
    expect(ok.body.data.source).toBe("ai");
    expect((await post(s, base({ source: "recurring" }))).status).toBe(400);
  });

  it("keeps the transaction type and category type together", async () => {
    const s = await loginAs(app, await createUser());
    const res = await post(s, base({ type: "income" })); // an expense category on an income
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Category is for expense/);
    expect((await post(s, base({ type: "income", category: String(salary._id) }))).status).toBe(201);
  });

  it("validates the required fields", async () => {
    const s = await loginAs(app, await createUser());
    expect((await post(s, base({ description: "" }))).status).toBe(400);
    expect((await post(s, base({ description: "x".repeat(121) }))).status).toBe(400);
    expect((await post(s, base({ date: "yesterday" }))).status).toBe(400);
    expect((await post(s, base({ category: "not-an-id" }))).status).toBe(400);
  });

  it("updates part of a transaction, and refuses an empty or inconsistent update", async () => {
    const s = await loginAs(app, await createUser());
    const { id } = (await post(s, base())).body.data;
    const patch = (body) => api().patch(`/api/v1/transactions/${id}`).set(auth(s)).send(body);
    const ok = await patch({ amountPaisa: 50_000 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.amountPaisa).toBe(50_000);
    expect(ok.body.data.description).toBe("Lunch");
    expect((await patch({})).status).toBe(400);
    expect((await patch({ type: "income" })).status).toBe(400); // the category is an expense category
  });

  it("deletes once, then reports not found", async () => {
    const s = await loginAs(app, await createUser());
    const { id } = (await post(s, base())).body.data;
    expect((await api().delete(`/api/v1/transactions/${id}`).set(auth(s))).status).toBe(204);
    expect((await api().delete(`/api/v1/transactions/${id}`).set(auth(s))).status).toBe(404);
  });
});

describe("listing", () => {
  let s;
  beforeAll(async () => {
    const u = await createUser();
    s = await loginAs(app, u);
    await insertTx(u, food, { amountPaisa: 10_000, description: "Lunch with team", date: new Date("2026-12-01T10:00:00+05:45") });
    await insertTx(u, transport, { amountPaisa: 25_000, description: "Taxi (airport) a+b", date: new Date("2026-12-05T00:00:00+05:45") });
    await insertTx(u, salary, { type: "income", amountPaisa: 500_000, description: "December salary", date: new Date("2026-12-10T00:00:00+05:45") });
    await insertTx(u, food, { amountPaisa: 70_000, description: "Dinner", date: new Date("2026-12-20T20:00:00+05:45") });
  });
  const list = (query) => api().get("/api/v1/transactions").set(auth(s)).query(query);

  it("returns newest first, with paging details", async () => {
    const res = await list({});
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    expect(res.body.data[0].description).toBe("Dinner");
    expect(res.body.totalPages).toBe(1);
  });

  it("filters by type, category and text", async () => {
    expect((await list({ type: "expense" })).body.total).toBe(3);
    expect((await list({ type: "income" })).body.total).toBe(1);
    expect((await list({ category: String(food._id) })).body.total).toBe(2);
    expect((await list({ search: "LUNCH" })).body.total).toBe(1); // case-insensitive
    expect((await list({ search: "a+b" })).body.total).toBe(1); // special characters are plain text
  });

  it("includes the from instant and excludes the to instant", async () => {
    const res = await list({ from: "2026-12-05T00:00:00+05:45", to: "2026-12-10T00:00:00+05:45" });
    expect(res.body.data.map((t) => t.description)).toEqual(["Taxi (airport) a+b"]); // the salary sits exactly on "to"
  });

  it("sorts and pages", async () => {
    expect((await list({ sortBy: "amountPaisa", order: "asc" })).body.data[0].amountPaisa).toBe(10_000);
    expect((await list({ sortBy: "amountPaisa", order: "desc" })).body.data[0].amountPaisa).toBe(500_000);
    const page2 = await list({ limit: 3, page: 2 });
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.totalPages).toBe(2);
  });
});

describe("the Free plan limit of 100 transactions per month", () => {
  it("blocks the 101st in a month, but not in another month", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await fillTransactions(u, food, 100, "2026-11-15T12:00:00+05:45");
    const blocked = await post(s, base({ date: "2026-11-20T12:00:00+05:45" }));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PLAN_LIMIT");
    expect((await post(s, base({ date: "2026-12-20T12:00:00+05:45" }))).status).toBe(201);
  });

  it("counts months in Nepal time", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await fillTransactions(u, food, 100, "2026-12-31T18:00:00Z"); // 23:45 on 31 December in Nepal
    expect((await post(s, base({ date: "2026-12-31T18:00:00Z" }))).status).toBe(403);
    expect((await post(s, base({ date: "2026-12-31T19:00:00Z" }))).status).toBe(201); // 00:45 on 1 January
  });

  it("does not limit Pro", async () => {
    const u = await createUser();
    await makePro(u);
    const s = await loginAs(app, u);
    await fillTransactions(u, food, 100, "2026-11-15T12:00:00+05:45");
    expect((await post(s, base({ date: "2026-11-20T12:00:00+05:45" }))).status).toBe(201);
  });
});