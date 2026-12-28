import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp, waitFor } from "../helpers/app.js";
import { auth, createUser, insertTx, loginAs, seedCategories } from "../helpers/factories.js";
import { Budget } from "../../src/modules/budgets/budget.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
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
const DAY = 86_400_000;

describe("forecast", () => {
  it("projects the month and flags a budget that is already beaten", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await Budget.create({ user: u._id, category: food._id, amountPaisa: 1_000 });
    await insertTx(u, food, { amountPaisa: 9_000 });
    const res = await api().get("/api/v1/ai/forecast").set(auth(s));
    expect(res.status).toBe(200);
    expect(res.body.data.total.spentPaisa).toBe(9_000);
    expect(res.body.data.total.projectedPaisa).toBeGreaterThanOrEqual(9_000);
    expect(res.body.data.budgets[0].willExceed).toBe(true);
  });

  it("is only available for the current month", async () => {
    const s = await loginAs(app, await createUser());
    expect((await api().get("/api/v1/ai/forecast").set(auth(s)).query({ month: "2025-01" })).status).toBe(400);
  });
});

describe("unusual expenses", () => {
  it("flags an expense far above the usual, then clears the flag when the amount is corrected", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    const usual = [44_000, 45_000, 46_000, 45_000, 45_500, 44_500];
    for (const [i, amountPaisa] of usual.entries()) {
      await insertTx(u, food, { amountPaisa, date: new Date(Date.now() - (i + 2) * DAY) });
    }

    const created = await api().post("/api/v1/transactions").set(auth(s)).send({ type: "expense", amountPaisa: 600_000, category: String(food._id), description: "Big dinner" });
    const id = created.body.data.id;
        await waitFor(async () => (await Transaction.findById(id)).anomaly?.flagged === true);
    await waitFor(async () => (await Notification.countDocuments({ user: u._id, type: "anomaly" })) === 1);
    expect(await Notification.countDocuments({ user: u._id, type: "anomaly" })).toBe(1); // exactly one, not more

    const listed = await api().get("/api/v1/ai/anomalies").set(auth(s));
    expect(listed.body.data.map((a) => a.id)).toContain(id);
    const inList = await api().get("/api/v1/transactions").set(auth(s));
    expect(inList.body.data.find((t) => t.id === id).anomaly).toMatchObject({ medianPaisa: 45_000 });

    await api().patch(`/api/v1/transactions/${id}`).set(auth(s)).send({ amountPaisa: 50_000 });
    await waitFor(async () => (await Transaction.findById(id)).anomaly?.flagged === false);
    expect((await api().get("/api/v1/ai/anomalies").set(auth(s))).body.data).toEqual([]);
  });

  it("does not flag a new category with no history, or small amounts", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    const res = await api().post("/api/v1/transactions").set(auth(s)).send({ type: "expense", amountPaisa: 900_000, category: String(transport._id), description: "First ever" });
    await new Promise((r) => setTimeout(r, 400));
    expect((await Transaction.findById(res.body.data.id)).anomaly.flagged).toBe(false);
  });
});

describe("quick add", () => {
  const parse = (s, text) => api().post("/api/v1/ai/parse-transaction").set(auth(s)).send({ text });

  it("turns a sentence into a draft and saves nothing", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    const res = await parse(s, "spent 450 on lunch yesterday");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ type: "expense", amountPaisa: 45_000, parsedBy: "rules" });
    expect(res.body.data.category.name).toBe("Food & Dining");
    expect(await Transaction.countDocuments({ user: u._id })).toBe(0);
  });

  it("reads income", async () => {
    const s = await loginAs(app, await createUser());
    const res = await parse(s, "got salary 80,000 today");
    expect(res.body.data).toMatchObject({ type: "income", amountPaisa: 8_000_000 });
    expect(res.body.data.category.name).toBe("Salary");
  });

  it("refuses several amounts, no amount, and too-short text", async () => {
    const s = await loginAs(app, await createUser());
    const many = await parse(s, "shopping 3000 and lunch 500");
    expect(many.status).toBe(422);
    expect(many.body.code).toBe("PARSE_MULTIPLE");
    expect((await parse(s, "hello there")).body.code).toBe("PARSE_FAILED");
    expect((await parse(s, "ab")).status).toBe(400);
  });

  it("reports that no AI provider is configured in tests", async () => {
    const s = await loginAs(app, await createUser());
    expect((await api().get("/api/v1/ai/status").set(auth(s))).body.data.llmEnabled).toBe(false);
  });
});

describe("monthly insights", () => {
  const generate = (s, month) => api().post("/api/v1/ai/insights/generate").set(auth(s)).send({ month });
  const seedMonth = (u, month) => insertTx(u, food, { amountPaisa: 120_000, date: new Date(`${month}-10T12:00:00+05:45`) });

  it("writes a summary from the numbers and caches it", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    await seedMonth(u, "2025-08");
    await insertTx(u, salary, { type: "income", amountPaisa: 500_000, date: new Date("2025-08-01T12:00:00+05:45") });
    const first = await generate(s, "2025-08");
    expect(first.status).toBe(200);
    expect(first.body.data.source).toBe("template");
    expect(first.body.data.narrative).toContain("Rs 1,200");
    expect(first.body.data.narrative).toContain("Rs 5,000");
    const second = await generate(s, "2025-08");
    expect(second.body.data.generatedAt).toBe(first.body.data.generatedAt);
    const read = await api().get("/api/v1/ai/insights").set(auth(s)).query({ month: "2025-08" });
    expect(read.body.data.narrative).toBe(first.body.data.narrative);
  });

  it("refuses future months and months without transactions", async () => {
    const s = await loginAs(app, await createUser());
    expect((await generate(s, "2099-01")).status).toBe(400);
    const empty = await generate(s, "2025-01");
    expect(empty.status).toBe(400);
    expect(empty.body.message).toMatch(/No transactions/);
  });

  it("allows 3 new insights a month on Free, and still serves cached ones", async () => {
    const u = await createUser();
    const s = await loginAs(app, u);
    for (const m of ["2025-08", "2025-09", "2025-10", "2025-11"]) await seedMonth(u, m);
    for (const m of ["2025-08", "2025-09", "2025-10"]) expect((await generate(s, m)).status).toBe(200);
    const blocked = await generate(s, "2025-11");
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PLAN_LIMIT");
    expect((await generate(s, "2025-08")).status).toBe(200); // cached: free
  });
});