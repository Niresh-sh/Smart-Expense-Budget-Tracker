import { MongoMemoryServer } from "mongodb-memory-server";

console.log("Starting a throwaway MongoDB (the first run downloads it)...");
const started = Date.now();
try {
  const mongod = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
  console.log("OK:", mongod.getUri(), `in ${Math.round((Date.now() - started) / 1000)}s`);
  await mongod.stop();
} catch (err) {
  console.log("FAILED after", Math.round((Date.now() - started) / 1000), "s:", err.message);
}