import "dotenv/config"; // only to read TEST_MONGO_URI: the test settings already blank the dangerous values
import mongoose from "mongoose";
import { inject } from "vitest";

export async function startTestApp() {
  let uri;
  const external = process.env.TEST_MONGO_URI;
  if (external) {
    const dbName = new URL(external).pathname.replace("/", "");
    if (!/test/i.test(dbName)) throw new Error('TEST_MONGO_URI must point at a database whose name contains "test"');
    uri = external;
  } else {
    uri = inject("mongoUri"); // started once for the whole run in tests/globalSetup.js
    if (!uri) throw new Error("No test database: globalSetup did not provide one");
  }

  await import("../../src/config/db.js"); // applies the production mongoose settings (sanitizeFilter, strictQuery)
  await mongoose.connect(uri);
  await clearDb(); // every file starts empty, even if an earlier run crashed

  const { createApp } = await import("../../src/app.js");
  const { registerListeners } = await import("../../src/events/listeners.js");
  registerListeners();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // unique indexes must exist before tests rely on them
  return createApp();
}

export async function clearDb() {
  for (const c of Object.values(mongoose.connection.collections)) await c.deleteMany({});
}

export async function stopTestApp() {
  await mongoose.disconnect();
}

// Waits for fire-and-forget work (emails, alerts) to finish
export async function waitFor(check, { timeout = 3000, interval = 25 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error("waitFor timed out");
}