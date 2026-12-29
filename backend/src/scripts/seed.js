import { connectDB, disconnectDB } from "../config/db.js";
import { seedSystemCategories } from "../modules/categories/category.seed.js";

await connectDB();
console.log(`Seeded ${await seedSystemCategories()} system categories`);
await disconnectDB();