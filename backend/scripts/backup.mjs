import fs from "node:fs";
import { spawnSync } from "node:child_process";

const uri = process.env.PROD_MONGO_URI;
if (!uri) {
  console.log('Set the production address first:  set "PROD_MONGO_URI=mongodb+srv://..."');
  process.exit(1);
}
fs.mkdirSync("backups", { recursive: true });
const file = `backups/smart-tracker-${new Date().toISOString().slice(0, 10)}.gz`;
const run = spawnSync("mongodump", [`--uri=${uri}`, "--gzip", `--archive=${file}`], { stdio: "inherit" });
console.log(run.status === 0 ? `\nBackup saved to ${file}` : "\nBackup FAILED");
process.exit(run.status ?? 1);