import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { clearDb, startTestApp, stopTestApp, waitFor } from "../helpers/app.js";
import { PASSWORD, cookieFrom, createUser, loginAs, auth } from "../helpers/factories.js";
import { User } from "../../src/modules/users/user.model.js";
import { AuthToken } from "../../src/modules/auth/authToken.model.js";
import { createAuthToken } from "../../src/modules/auth/authToken.service.js";

let app;
beforeAll(async () => {
  app = await startTestApp();
});
afterAll(async () => {
  await clearDb();
  await stopTestApp();
});

const api = () => request(app);
const unique = (tag) => `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
const registration = (email, extra = {}) => ({ name: "Test Person", email, password: PASSWORD, confirmPassword: PASSWORD, ...extra });
const login = (email, password = PASSWORD) => api().post("/api/v1/auth/login").send({ email, password });
const refresh = (cookie) => api().post("/api/v1/auth/refresh").set("Cookie", cookie);

describe("registration", () => {
  it("answers 202 and sends a verification token for a new email", async () => {
    const email = unique("new");
    const res = await api().post("/api/v1/auth/register").send(registration(email));
    expect(res.status).toBe(202);
    const user = await User.findOne({ email });
    expect(user.emailVerified).toBe(false);
    await waitFor(async () => (await AuthToken.countDocuments({ user: user._id, type: "verify_email" })) === 1);
  });

  it("gives the identical answer for an email that already exists", async () => {
    const email = unique("dup");
    const first = await api().post("/api/v1/auth/register").send(registration(email));
    const second = await api().post("/api/v1/auth/register").send(registration(email));
    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
    expect(await User.countDocuments({ email })).toBe(1);
  });

  it("ignores a client-supplied role", async () => {
    const email = unique("role");
    await api().post("/api/v1/auth/register").send(registration(email, { role: "admin" }));
    expect((await User.findOne({ email })).role).toBe("user");
  });

  it("explains weak and mismatched passwords field by field", async () => {
    const weak = await api().post("/api/v1/auth/register").send(registration(unique("w"), { password: "abc", confirmPassword: "abc" }));
    expect(weak.status).toBe(400);
    expect(weak.body.errors.map((e) => e.path)).toContain("password");
    const mismatch = await api().post("/api/v1/auth/register").send(registration(unique("m"), { confirmPassword: "Other#Pass123" }));
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.errors.map((e) => e.path)).toContain("confirmPassword");
  });
});

describe("login", () => {
  it("returns an access token and a protected refresh cookie, and never the password hash", async () => {
    const user = await createUser();
    const res = await login(user.email);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe(user.email);
    expect(res.text).not.toMatch(/passwordHash|\$2[aby]\$/);
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("refreshToken="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("answers the same for a wrong password and an unknown email", async () => {
    const user = await createUser();
    const wrong = await login(user.email, "Wrong#Pass999");
    const unknown = await login(unique("ghost"), "Wrong#Pass999");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it("asks unverified users to verify first, and refuses disabled accounts", async () => {
    const unverified = await createUser({ emailVerified: false });
    const res = await login(unverified.email);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
    const disabled = await createUser({ status: "disabled" });
    expect((await login(disabled.email)).status).toBe(403);
  });

  it("rejects operator objects instead of treating them as queries", async () => {
    const res = await api().post("/api/v1/auth/login").send({ email: { $ne: null }, password: "x" });
    expect(res.status).toBe(400);
  });

  it("locks an account after 10 failures, even for the right password", async () => {
    const user = await createUser();
    for (let i = 0; i < 10; i++) expect((await login(user.email, "Wrong#Pass999")).status).toBe(401);
    const locked = await login(user.email);
    expect(locked.status).toBe(429);
    expect(locked.body.code).toBe("LOGIN_LOCKED");
  });
});

describe("sessions", () => {
  it("rotates the refresh token, and treats reuse as theft", async () => {
    const user = await createUser();
    const first = await loginAs(app, user);
    const r1 = await refresh(first.cookie);
    expect(r1.status).toBe(200);
    const second = cookieFrom(r1);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first.cookie);
    expect((await refresh(first.cookie)).status).toBe(401); // the old token again: stolen
    expect((await refresh(second)).status).toBe(401); // so the whole family is dead
  });

  it("refuses refresh without a cookie, and requests from another origin", async () => {
    expect((await api().post("/api/v1/auth/refresh")).status).toBe(401);
    expect((await api().post("/api/v1/auth/refresh").set("Origin", "https://evil.example")).status).toBe(403);
    expect((await api().post("/api/v1/auth/refresh").set("Origin", "http://localhost:5173")).status).toBe(401);
  });

  it("logs out by revoking the refresh token", async () => {
    const session = await loginAs(app, await createUser());
    expect((await api().post("/api/v1/auth/logout").set("Cookie", session.cookie)).status).toBe(204);
    expect((await refresh(session.cookie)).status).toBe(401);
  });

  it("serves the profile only to a valid token", async () => {
    const user = await createUser();
    const session = await loginAs(app, user);
    const me = await api().get("/api/v1/auth/me").set(auth(session));
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(user.email);
    expect((await api().get("/api/v1/auth/me")).status).toBe(401);
  });

  it("signs out every device at once", async () => {
    const user = await createUser();
    const one = await loginAs(app, user);
    const two = await loginAs(app, user);
    expect((await api().post("/api/v1/auth/logout-all").set(auth(one))).status).toBe(204);
    expect((await refresh(one.cookie)).status).toBe(401);
    expect((await refresh(two.cookie)).status).toBe(401);
  });
});

describe("email verification", () => {
  it("verifies once, then the link is spent", async () => {
    const user = await createUser({ emailVerified: false });
    const token = await createAuthToken(user._id, "verify_email", 3_600_000);
    expect((await api().post("/api/v1/auth/verify-email").send({ token })).status).toBe(200);
    expect((await api().post("/api/v1/auth/verify-email").send({ token })).status).toBe(400);
    expect((await login(user.email)).status).toBe(200);
  });

  it("rejects an unknown token", async () => {
    const res = await api().post("/api/v1/auth/verify-email").send({ token: "x".repeat(40) });
    expect(res.status).toBe(400);
  });
});

describe("password reset", () => {
  it("answers the same for real and unknown emails", async () => {
    const user = await createUser();
    const real = await api().post("/api/v1/auth/forgot-password").send({ email: user.email });
    const unknown = await api().post("/api/v1/auth/forgot-password").send({ email: unique("nobody") });
    expect(real.status).toBe(200);
    expect(unknown.status).toBe(real.status);
    expect(unknown.body).toEqual(real.body);
  });

  it("sets a new password, ends old sessions, and cannot be reused", async () => {
    const user = await createUser();
    const session = await loginAs(app, user);
    const token = await createAuthToken(user._id, "reset_password", 1_800_000);
    const NEW = "Brand#New123";
    const done = await api().post("/api/v1/auth/reset-password").send({ token, password: NEW, confirmPassword: NEW });
    expect(done.status).toBe(200);
    expect((await login(user.email)).status).toBe(401); // the old password
    expect((await login(user.email, NEW)).status).toBe(200);
    expect((await refresh(session.cookie)).status).toBe(401); // the old session
    expect((await api().post("/api/v1/auth/reset-password").send({ token, password: NEW, confirmPassword: NEW })).status).toBe(400);
  });
});

describe("change password", () => {
  const NEW = "Newer#Pass456";
  const change = (session, body) => api().post("/api/v1/auth/change-password").set(auth(session)).send(body);

  it("needs the correct current password", async () => {
    const session = await loginAs(app, await createUser());
    const res = await change(session, { currentPassword: "Wrong#Pass999", password: NEW, confirmPassword: NEW });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("WRONG_PASSWORD");
  });

  it("refuses the same password again", async () => {
    const session = await loginAs(app, await createUser());
    expect((await change(session, { currentPassword: PASSWORD, password: PASSWORD, confirmPassword: PASSWORD })).status).toBe(400);
  });

  it("signs out other devices but keeps this one", async () => {
    const user = await createUser();
    const here = await loginAs(app, user);
    const other = await loginAs(app, user);
    const res = await change(here, { currentPassword: PASSWORD, password: NEW, confirmPassword: NEW });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect((await refresh(other.cookie)).status).toBe(401);
    expect((await refresh(cookieFrom(res))).status).toBe(200);
    expect((await login(user.email)).status).toBe(401);
    expect((await login(user.email, NEW)).status).toBe(200);
  });
});