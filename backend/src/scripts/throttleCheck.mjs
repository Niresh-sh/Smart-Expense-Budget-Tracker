import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { LoginThrottle } from "../modules/auth/loginThrottle.model.js";
import { assertNotLocked, recordFailure, clearFailures, keyFor } from "../modules/auth/loginThrottle.service.js";

await connectDB();
const stamp = Date.now();
const [a, b, c] = ["a", "b", "c"].map((t) => `throttle-${t}-${stamp}@example.com`);
const report = (name, ok, detail = "") => console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
const locked = async (email) => {
  try {
    await assertNotLocked(email);
    return false;
  } catch (e) {
    return e.status === 429;
  }
};

for (let i = 0; i < 9; i++) await recordFailure(a);
report("9 failures: not locked", !(await locked(a)));
await recordFailure(a);
report("10 failures: locked", await locked(a));
report("a different email is unaffected", !(await locked(b)));
await clearFailures(a);
report("a successful login clears the counter", !(await locked(a)));

for (let i = 0; i < 10; i++) await recordFailure(b);
report("an email with no account locks the same way", await locked(b));

await LoginThrottle.collection.updateOne({ key: keyFor(b) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
report("an expired window no longer locks", !(await locked(b)));
await recordFailure(b);
const fresh = await LoginThrottle.findOne({ key: keyFor(b) });
report("a new window starts again at 1", fresh.count === 1, `(${fresh.count})`);

await Promise.all(Array.from({ length: 12 }, () => recordFailure(c)));
const row = await LoginThrottle.findOne({ key: keyFor(c) });
report("12 parallel failures are all counted", row.count === 12, `(${row.count})`);
report("parallel failures lock the account", await locked(c));

const keys = [a, b, c].map(keyFor);
await LoginThrottle.deleteMany({ key: mongoose.trusted({ $in: keys }) });
await disconnectDB();