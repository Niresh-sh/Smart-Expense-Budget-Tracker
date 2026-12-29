import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Category } from "../modules/categories/category.model.js";
import { Transaction } from "../modules/transactions/transaction.model.js";
import { Budget } from "../modules/budgets/budget.model.js";
import { RecurringRule } from "../modules/recurring/recurring.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Insight } from "../modules/ai/insight.model.js";
import { Payment } from "../modules/billing/payment.model.js";
import { LoginThrottle } from "../modules/auth/loginThrottle.model.js";
import { keyFor } from "../modules/auth/loginThrottle.service.js";
import { purgeAccount } from "../modules/users/account.service.js";

const BASE = `http://localhost:${env.PORT}/api/v1`;
const stamp = Date.now();
const PASS = "Attack#12345";
let passed = 0;
let failed = 0;

const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
};

async function call(method, path, { token, body, raw, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text, headers: res.headers, cookies: res.headers.getSetCookie?.() ?? [] };
}

// ---------- setup ----------
const alive = await fetch(`http://localhost:${env.PORT}/health`).catch(() => null);
if (!alive?.ok) {
  console.log(`The API is not running on port ${env.PORT}. Start it with "npm run dev" in another terminal, then run this again.`);
  process.exit(1);
}

await connectDB();
const mkUser = async (tag, extra = {}) =>
  User.create({
    name: `Attack ${tag}`,
    email: `attack-${tag}-${stamp}@example.com`,
    passwordHash: await bcrypt.hash(PASS, 4),
    emailVerified: true,
    preferences: { emailNotifications: false },
    ...extra,
  });
const A = await mkUser("a");
const B = await mkUser("b");
const D = await mkUser("d", { status: "disabled" });
const E = await mkUser("e");

const login = async (u) => {
  const r = await call("POST", "/auth/login", { body: { email: u.email, password: PASS } });
  return { token: r.json?.accessToken, cookie: r.cookies.find((c) => c.startsWith("refreshToken="))?.split(";")[0], res: r };
};
const a = await login(A);
const b = await login(B);
if (!a.token || !b.token) {
  console.log("Setup failed: could not log in the test users.", a.res.status, a.res.text);
  process.exit(1);
}

const sysCat = await Category.findOne({ user: null, type: "expense" });
if (!sysCat) {
  console.log('No system categories found. Run "npm run seed" first.');
  process.exit(1);
}
const catB = await Category.create({ user: B._id, name: `Secret ${stamp}`, type: "expense" });
const txB = await Transaction.create({ user: B._id, type: "expense", amountPaisa: 99_900, category: catB._id, description: "B secret", date: new Date() });
const budgetB = await Budget.create({ user: B._id, category: catB._id, amountPaisa: 500_000 });
const ruleB = await RecurringRule.create({ user: B._id, type: "expense", amountPaisa: 1_000, category: catB._id, description: "B rule", frequency: "monthly", dayOfMonth: 1, startDate: new Date(), nextRunAt: new Date() });
const noteB = await Notification.create({ user: B._id, type: "system", title: "B note", message: "private" });
await Insight.create({ user: B._id, period: "2026-11", narrative: "B private insight", source: "template", generatedAt: new Date() });
await Payment.create({ user: B._id, planId: "monthly", days: 30, amountPaisa: 19_900, purchaseOrderId: `ATK-${stamp}`, pidx: `atk${stamp}`, status: "pending" });

const sign = (payload, secret = env.JWT_ACCESS_SECRET, opts = {}) =>
  jwt.sign(payload, secret, { algorithm: "HS256", issuer: "smart-tracker", expiresIn: "5m", subject: String(A._id), ...opts });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const goodTx = { type: "expense", amountPaisa: 1_000, category: String(sysCat._id), description: "attack test" };

// ---------- access control ----------
console.log("\n-- Access control --");
check("no token is refused", (await call("GET", "/transactions")).status === 401);
check("A cannot read B's transaction", (await call("GET", `/transactions/${txB._id}`, { token: a.token })).status === 404);
check("A cannot edit B's transaction", (await call("PATCH", `/transactions/${txB._id}`, { token: a.token, body: { amountPaisa: 1 } })).status === 404);
check("A cannot delete B's transaction", (await call("DELETE", `/transactions/${txB._id}`, { token: a.token })).status === 404);
const txAfter = await Transaction.findById(txB._id);
check("B's transaction is untouched", txAfter && txAfter.amountPaisa === 99_900);
check("A cannot edit B's budget", (await call("PATCH", `/budgets/${budgetB._id}`, { token: a.token, body: { amountPaisa: 1 } })).status === 404);
check("A cannot delete B's budget", (await call("DELETE", `/budgets/${budgetB._id}`, { token: a.token })).status === 404);
check("B's budget is untouched", (await Budget.findById(budgetB._id))?.amountPaisa === 500_000);
check("A cannot pause B's recurring rule", (await call("PATCH", `/recurring/${ruleB._id}`, { token: a.token, body: { active: false } })).status === 404);
check("B's rule is untouched", (await RecurringRule.findById(ruleB._id))?.active === true);
check("A cannot mark B's notification read", (await call("PATCH", `/notifications/${noteB._id}/read`, { token: a.token })).status === 404);
check("B's notification is still unread", (await Notification.findById(noteB._id))?.readAt === null);
check("A cannot use B's category for a transaction", (await call("POST", "/transactions", { token: a.token, body: { ...goodTx, category: String(catB._id) } })).status === 400);
check("A cannot put a budget on B's category", (await call("POST", "/budgets", { token: a.token, body: { category: String(catB._id), amountPaisa: 1_000 } })).status === 400);
const list = await call("GET", "/transactions", { token: a.token });
check("A's transaction list has none of B's data", list.status === 200 && !list.text.includes("B secret") && !list.text.includes(String(txB._id)));
const cats = await call("GET", "/categories", { token: a.token });
check("A's category list has none of B's custom categories", cats.status === 200 && !cats.text.includes(`Secret ${stamp}`));
const ins = await call("GET", "/ai/insights?month=2026-11", { token: a.token });
check("A cannot see B's insight", ins.status === 200 && ins.json?.data === null);
check("A cannot verify B's payment", (await call("POST", "/billing/verify", { token: a.token, body: { pidx: `atk${stamp}` } })).status === 404);

// ---------- admin ----------
console.log("\n-- Admin --");
check("normal user is refused on /admin/stats", (await call("GET", "/admin/stats", { token: a.token })).status === 403);
check("normal user is refused on /admin/users", (await call("GET", "/admin/users", { token: a.token })).status === 403);
check("normal user cannot grant Pro", (await call("POST", `/admin/users/${A._id}/plan`, { token: a.token, body: { action: "grant", days: 365, reason: "free pro please" } })).status === 403);
check("no token is refused on /admin/stats", (await call("GET", "/admin/stats")).status === 401);
const forgedAdmin = sign({ role: "admin" });
check("a validly signed token claiming role admin still fails", (await call("GET", "/admin/stats", { token: forgedAdmin })).status === 403);

// ---------- injection and validation ----------
console.log("\n-- Injection and validation --");
check("operator in a filter value is rejected", (await call("GET", "/transactions?type%5B%24ne%5D=x", { token: a.token })).status === 400);
check("operator in another filter is rejected", (await call("GET", "/transactions?category%5B%24gt%5D=", { token: a.token })).status === 400);
const t0 = Date.now();
const bomb = await call("GET", `/transactions?search=${encodeURIComponent("(a+)+$")}`, { token: a.token });
check("a regex bomb search is harmless", bomb.status === 200 && Date.now() - t0 < 3000, `(${Date.now() - t0} ms)`);
check("huge page size is rejected", (await call("GET", "/transactions?limit=100000", { token: a.token })).status === 400);
check("sorting by a secret field is rejected", (await call("GET", "/transactions?sortBy=passwordHash", { token: a.token })).status === 400);
check("a malformed id is rejected", (await call("GET", "/transactions/not-an-id", { token: a.token })).status === 400);
check("a fractional amount is rejected", (await call("POST", "/transactions", { token: a.token, body: { ...goodTx, amountPaisa: 450.5 } })).status === 400);
check("a negative amount is rejected", (await call("POST", "/transactions", { token: a.token, body: { ...goodTx, amountPaisa: -5 } })).status === 400);
check("a text amount is rejected", (await call("POST", "/transactions", { token: a.token, body: { ...goodTx, amountPaisa: "450" } })).status === 400);
check("source: recurring cannot be set by a user", (await call("POST", "/transactions", { token: a.token, body: { ...goodTx, source: "recurring" } })).status === 400);
check("malformed JSON is rejected", (await call("POST", "/transactions", { token: a.token, raw: "{bad json" })).status === 400);
check("an oversized body is rejected", (await call("POST", "/transactions", { token: a.token, raw: JSON.stringify({ x: "a".repeat(200_000) }) })).status === 413);
check("operator objects in the login body are rejected", (await call("POST", "/auth/login", { body: { email: { $ne: null }, password: "x" } })).status === 400);

console.log("\n-- Mass assignment --");
const mass = await call("POST", "/transactions", { token: a.token, body: { ...goodTx, description: "mass test", user: String(B._id) } });
const massDoc = mass.json?.data?.id ? await Transaction.findById(mass.json.data.id) : null;
check("a client-supplied user is ignored", mass.status === 201 && massDoc && massDoc.user.equals(A._id));
const roleEmail = `attack-role-${stamp}@example.com`;
const reg = await call("POST", "/auth/register", { body: { name: "Role Test", email: roleEmail, password: PASS, confirmPassword: PASS, role: "admin" } });
const roleUser = await User.findOne({ email: roleEmail });
check("registering with role admin gives a normal user", reg.status === 202 && roleUser?.role === "user");

// ---------- tokens ----------
console.log("\n-- Tokens --");
const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: String(A._id), role: "admin", iss: "smart-tracker", exp: Math.floor(Date.now() / 1000) + 300 })}.`;
check("a token with alg none is refused", (await call("GET", "/transactions", { token: none })).status === 401);
check("a tampered token is refused", (await call("GET", "/transactions", { token: `${a.token.slice(0, -2)}xx` })).status === 401);
check("a token signed with another secret is refused", (await call("GET", "/transactions", { token: sign({ role: "admin" }, "x".repeat(40)) })).status === 401);
check("a token with another algorithm is refused", (await call("GET", "/transactions", { token: sign({ role: "user" }, env.JWT_ACCESS_SECRET, { algorithm: "HS384" }) })).status === 401);
check("a token from another issuer is refused", (await call("GET", "/transactions", { token: sign({ role: "user" }, env.JWT_ACCESS_SECRET, { issuer: "someone-else" }) })).status === 401);
const expired = jwt.sign({ role: "user", exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_ACCESS_SECRET, { algorithm: "HS256", issuer: "smart-tracker", subject: String(A._id) });
const expRes = await call("GET", "/transactions", { token: expired });
check("an expired token is refused with TOKEN_EXPIRED", expRes.status === 401 && expRes.json?.code === "TOKEN_EXPIRED");
const ghost = await call("GET", "/transactions", { token: sign({ role: "user" }, env.JWT_ACCESS_SECRET, { subject: String(new mongoose.Types.ObjectId()) }) });
check("a valid token for a user that does not exist is refused", ghost.status === 401);
const disabledTry = await call("GET", "/transactions", { token: sign({ role: "user" }, env.JWT_ACCESS_SECRET, { subject: String(D._id) }) });
check("a valid token for a disabled user is refused", disabledTry.status === 401 && disabledTry.json?.code === "ACCOUNT_INACTIVE");
check("a disabled user cannot log in", (await call("POST", "/auth/login", { body: { email: D.email, password: PASS } })).status === 403);
check("a token without the Bearer prefix is refused", (await call("GET", "/transactions", { headers: { Authorization: a.token } })).status === 401);

// ---------- sessions ----------
console.log("\n-- Sessions --");
const s = await login(A);
const r1 = await call("POST", "/auth/refresh", { headers: { Cookie: s.cookie } });
const cookie2 = r1.cookies.find((c) => c.startsWith("refreshToken="))?.split(";")[0];
check("refresh works once and issues a new cookie", r1.status === 200 && Boolean(cookie2) && cookie2 !== s.cookie);
check("reusing the old refresh token is refused", (await call("POST", "/auth/refresh", { headers: { Cookie: s.cookie } })).status === 401);
check("...and the whole token family is revoked", (await call("POST", "/auth/refresh", { headers: { Cookie: cookie2 } })).status === 401);
check("a request from a foreign Origin is refused", (await call("POST", "/auth/refresh", { headers: { Origin: "https://evil.example" } })).status === 403);

// ---------- payments ----------
console.log("\n-- Payments --");
check("an unknown payment reference is refused", (await call("POST", "/billing/verify", { token: a.token, body: { pidx: "abcdefghij1234567890" } })).status === 404);
check("an unknown plan cannot be bought", (await call("POST", "/billing/checkout", { token: a.token, body: { plan: "lifetime" } })).status === 400);
check("the free plan cannot be 'bought'", (await call("POST", "/billing/checkout", { token: a.token, body: { plan: "free" } })).status === 400);

// ---------- leaks ----------
console.log("\n-- Leaks --");
const me = await call("GET", "/auth/me", { token: a.token });
check("/auth/me shows no password hash", me.status === 200 && !/passwordHash|\$2[aby]\$/.test(me.text));
const lg = await call("POST", "/auth/login", { body: { email: A.email, password: PASS } });
check("login response shows no password hash", lg.status === 200 && !/passwordHash|\$2[aby]\$/.test(lg.text));
check("responses are not cacheable", (me.headers.get("cache-control") ?? "").includes("no-store"));
check("X-Powered-By is hidden", !me.headers.get("x-powered-by"));
const nf = await call("GET", "/does-not-exist");
check("an unknown route leaks nothing but a message", nf.status === 404 && Object.keys(nf.json ?? {}).join() === "message");
const bad = await call("POST", "/transactions", { token: a.token, raw: "{bad json" });
check("an error response contains no stack trace", !/\bat .+\(.+:\d+:\d+\)/.test(bad.text) && !bad.text.includes("node_modules"));

console.log("\n-- Account enumeration --");
const wrongPw = await call("POST", "/auth/login", { body: { email: A.email, password: "Wrong#Pass1" } });
const noUser = await call("POST", "/auth/login", { body: { email: `nobody-${stamp}@example.com`, password: "Wrong#Pass1" } });
check("login: wrong password and unknown email look identical", wrongPw.status === 401 && noUser.status === 401 && wrongPw.text === noUser.text);
const f1 = await call("POST", "/auth/forgot-password", { body: { email: A.email } });
const f2 = await call("POST", "/auth/forgot-password", { body: { email: `nobody-${stamp}@example.com` } });
check("forgot password: existing and unknown emails look identical", f1.status === f2.status && f1.text === f2.text);
const r2 = await call("POST", "/auth/register", { body: { name: "Dup Test", email: A.email, password: PASS, confirmPassword: PASS } });
const r3 = await call("POST", "/auth/register", { body: { name: "New Test", email: `attack-new-${stamp}@example.com`, password: PASS, confirmPassword: PASS } });
check("register: an existing and a new email look identical", r2.status === r3.status && r2.text === r3.text);

// ---------- abuse (last: it uses up the login limits for this IP) ----------
console.log("\n-- Brute force --");
const statuses = [];
for (let i = 0; i < 12; i++) {
  statuses.push((await call("POST", "/auth/login", { body: { email: E.email, password: "Wrong#Pass1" } })).status);
}
check("repeated wrong passwords end in HTTP 429", statuses.includes(429) && statuses.at(-1) === 429, `(${statuses.join(" ")})`);
check("even the correct password is refused while locked", (await call("POST", "/auth/login", { body: { email: E.email, password: PASS } })).status === 429);

// ---------- cleanup ----------
console.log(`\n${passed} passed, ${failed} failed`);
await new Promise((r) => setTimeout(r, 500));
const leftovers = await User.find({ email: /^attack-.+@example\.com$/ }).select("_id");
for (const u of leftovers) await purgeAccount(u._id);
await Payment.deleteMany({ purchaseOrderId: /^ATK-/ });
const emails = [E.email, A.email, `nobody-${stamp}@example.com`];
await LoginThrottle.deleteMany({ key: mongoose.trusted({ $in: emails.map(keyFor) }) });
await disconnectDB();
process.exit(failed ? 1 : 0);