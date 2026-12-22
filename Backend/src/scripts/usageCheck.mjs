import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { consumeUsage, refundUsage } from "../modules/billing/plan.service.js";
import { Usage } from "../modules/billing/usage.model.js";

await connectDB();
const P = "2099-01-01"; // a date that can never clash with real data

const a = new mongoose.Types.ObjectId();
const seq = [];
for (let i = 0; i < 3; i++) seq.push(await consumeUsage(a, "ai_parse", P, 2));
console.log("sequential, limit 2 (expect true,true,false):", seq.join(","));
await refundUsage(a, "ai_parse", P);
console.log("after one refund (expect true):", await consumeUsage(a, "ai_parse", P, 2));

const b = new mongoose.Types.ObjectId();
const results = await Promise.all(Array.from({ length: 6 }, () => consumeUsage(b, "ai_parse", P, 2)));
console.log("6 parallel, limit 2 (expect exactly 2 true):", results.filter(Boolean).length);

await Usage.deleteMany({ period: P });
await disconnectDB();