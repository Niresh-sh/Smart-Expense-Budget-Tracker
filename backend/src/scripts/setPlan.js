import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";

const [email, tier = "pro", monthsArg = "1"] = process.argv.slice(2);
const months = Number(monthsArg);

if (!email || !["pro", "free"].includes(tier) || !Number.isFinite(months) || months < 0) {
  console.log("Usage: npm run plan:set -- <email> <pro|free> [months]");
  process.exit(1);
}

await connectDB();
const proUntil = tier === "pro" ? new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000) : null;
const res = await User.updateOne({ email: email.toLowerCase() }, { "plan.tier": tier, "plan.proUntil": proUntil });
console.log(res.matchedCount ? `Set ${email} to ${tier}${proUntil ? ` until ${proUntil.toISOString()}` : ""}` : "No user with that email");
await disconnectDB();