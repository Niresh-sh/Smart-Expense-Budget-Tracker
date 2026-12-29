import { connectDB, disconnectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { purgeAccount } from "../modules/users/account.service.js";

const [email, flag] = process.argv.slice(2);
if (!email || flag !== "--yes") {
  console.log("Usage: npm run user:delete -- <email> --yes   (permanent: erases the account and its data)");
  process.exit(1);
}
await connectDB();
const user = await User.findOne({ email: email.toLowerCase() }).select("_id");
if (!user) console.log("No user with that email");
else {
  await purgeAccount(user._id);
  console.log(`Deleted ${email}`);
}
await disconnectDB();