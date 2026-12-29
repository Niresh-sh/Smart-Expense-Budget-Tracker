import { afterEach, describe, expect, it, vi } from "vitest";

const saved = { EMAIL_FROM: process.env.EMAIL_FROM };
async function loadEmail(env = {}) {
  vi.resetModules(); // the settings are read when the module loads
  Object.assign(process.env, env);
  return import("../../src/providers/email/index.js");
}
afterEach(() => {
  process.env.BREVO_API_KEY = "";
  if (saved.EMAIL_FROM === undefined) delete process.env.EMAIL_FROM;
  else process.env.EMAIL_FROM = saved.EMAIL_FROM;
  vi.unstubAllGlobals();
});

const mail = { to: "a@b.com", subject: "Hi", text: "plain", html: "<p>plain</p>" };

describe("sender parsing", () => {
  it("splits a display name from the address", async () => {
    const { parseSender } = await loadEmail();
    expect(parseSender("Smart Tracker <me@example.com>")).toEqual({ name: "Smart Tracker", email: "me@example.com" });
    expect(parseSender('"Smart, Tracker" <me@example.com>')).toEqual({ name: "Smart, Tracker", email: "me@example.com" });
    expect(parseSender("me@example.com")).toEqual({ email: "me@example.com" });
  });
});

describe("sending through Brevo", () => {
  it("posts the message over HTTPS with the key in a header", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);
    const { sendEmail } = await loadEmail({ BREVO_API_KEY: "test-key", EMAIL_FROM: "Smart Tracker <sender@example.com>" });
    await sendEmail(mail);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers["api-key"]).toBe("test-key");
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: "Smart Tracker", email: "sender@example.com" },
      to: [{ email: "a@b.com" }],
      subject: "Hi",
      textContent: "plain",
      htmlContent: "<p>plain</p>",
    });
  });

  it("reports a rejection without leaking the key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => '{"message":"Key not found"}' }));
    const { sendEmail } = await loadEmail({ BREVO_API_KEY: "secret-key-123" });
    const err = await sendEmail(mail).catch((e) => e);
    expect(err.message).toMatch(/HTTP 401/);
    expect(err.message).not.toContain("secret-key-123");
  });

  it("sends nothing at all when no provider is configured", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { sendEmail } = await loadEmail({ BREVO_API_KEY: "" });
    await expect(sendEmail(mail)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});