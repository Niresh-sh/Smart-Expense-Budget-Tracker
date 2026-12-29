const base = (process.argv[2] ?? "").replace(/\/+$/, "");
const [email, password] = [process.argv[3], process.argv[4]];
if (!/^https?:\/\//.test(base)) {
  console.log("Usage: npm run smoke -- https://your-app.onrender.com [email password]");
  process.exit(1);
}

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
};
const call = async (path, init = {}) => {
  const res = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(120_000), ...init });
  return { res, text: await res.text() };
};

console.log(`Checking ${base} (the first request may take a minute if the host was asleep)\n`);

const health = await call("/health");
check("health check is OK", health.res.status === 200 && health.text.includes('"ok"'));

const home = await call("/");
check("the app's home page is served", home.res.status === 200 && home.text.includes('id="root"'));
check("a deep link opens the app", (await call("/transactions")).text.includes('id="root"'));
const h = home.res.headers;
check("security headers are present", Boolean(h.get("content-security-policy")) && h.get("x-content-type-options") === "nosniff");
check("the framework is hidden", !h.get("x-powered-by"));
if (base.startsWith("https://")) check("HSTS is on", Boolean(h.get("strict-transport-security")));

const plans = await call("/api/v1/billing/plans");
check("the API answers", plans.res.status === 200);
check("API responses are not cacheable", (plans.res.headers.get("cache-control") ?? "").includes("no-store"));
check("payments report their mode", typeof JSON.parse(plans.text).data?.[1]?.testMode === "boolean", `(test mode: ${JSON.parse(plans.text).data?.[1]?.testMode})`);

check("private routes need a login", (await call("/api/v1/transactions")).res.status === 401);
const unknown = await call("/api/v1/nope");
check("an unknown API path is a JSON 404", unknown.res.status === 404 && unknown.text.startsWith("{"));
check("admin routes need a login", (await call("/api/v1/admin/stats")).res.status === 401);
const bad = await call("/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "nobody@example.com", password: "Wrong#Pass999" }) });
check("a wrong login is refused without a cookie", bad.res.status === 401 && !bad.res.headers.get("set-cookie"));
const jobs = await call("/internal/jobs/plans", { method: "POST" });
check("the job endpoint refuses strangers", [403, 404].includes(jobs.res.status), `(${jobs.res.status})`);
check("an env file is not served", !(await call("/.env")).text.includes("MONGO_URI"));

if (email && password) {
  const login = await call("/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const cookie = login.res.headers.get("set-cookie") ?? "";
  check("login works", login.res.status === 200);
  check("the session cookie is protected", /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie) && (!base.startsWith("https://") || /Secure/i.test(cookie)) && /Path=\/api\/v1\/auth/.test(cookie));
  check("no password hash leaks", !/passwordHash|\$2[aby]\$/.test(login.text));
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);