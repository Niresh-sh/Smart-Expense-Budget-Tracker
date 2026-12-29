import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";

const [email, role] = process.argv.slice(2);
if (!email || !["admin", "user"].includes(role)) {
  console.log("Usage: npm run admin:set -- <email> <admin|user>");
  process.exit(1);
}

await connectDB();
const res = await User.updateOne({ email: email.toLowerCase() }, { role });
console.log(res.matchedCount ? `${email} is now: ${role}` : "No user with that email");
await disconnectDB();