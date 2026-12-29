import "dotenv/config"; // only to read TEST_MONGO_URI
import { MongoMemoryServer } from "mongodb-memory-server";

let mongod;

export async function setup({ provide }) {
  if (process.env.TEST_MONGO_URI) return; // the helper will use that database instead
  mongod = await MongoMemoryServer.create({
    binary: { version: "7.0.14" },
    instance: { launchTimeout: 120_000 }, // the first start after a download can be slow on Windows
  });
  provide("mongoUri", mongod.getUri("smart_tracker_test"));
}

export async function teardown() {
  if (mongod) await mongod.stop();
}