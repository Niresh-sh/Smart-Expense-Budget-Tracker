import { spawnSync } from "node:child_process";

const git = (args) => spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const KINDS = {
  "database address with a password": "mongodb(\\+srv)?://[A-Za-z0-9_.-]+:[^@/[:space:]]+@",
  "JWT secret value": "JWT_(ACCESS_)?SECRET=[A-Za-z0-9_-]{24,}",
  "Khalti secret key value": "KHALTI_SECRET_KEY=[A-Za-z0-9_-]{16,}",
  "email password value": "SMTP_PASS=[^[:space:]]{6,}",
  "Brevo key": "xkeysib-[A-Za-z0-9-]{20,}",
  "Google API key": "AIza[0-9A-Za-z_-]{20,}",
  "jobs token value": "JOBS_TOKEN=[A-Za-z0-9]{32,}",
  "private key": "-----BEGIN [A-Z ]*PRIVATE KEY-----",
};

const revs = git(["rev-list", "--all"]).stdout.split("\n").filter(Boolean);
console.log(`Scanning ${revs.length} commit(s)...\n`);

let found = 0;
for (const rev of revs) {
  for (const [kind, pattern] of Object.entries(KINDS)) {
    // -l lists file names only, so no secret value is ever printed
    const res = git(["grep", "-I", "-l", "-E", pattern, rev, "--", ".", ":(exclude)*.example"]);
    for (const line of res.stdout.split("\n").filter(Boolean)) {
      found++;
      console.log(`${rev.slice(0, 7)}  ${line.slice(rev.length + 1)}  <- ${kind}`);
    }
  }
}
console.log(found ? `\n${found} possible secret(s) found in history` : "No secrets found in any commit");
process.exit(found ? 1 : 0);