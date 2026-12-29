import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const roots = process.argv.slice(2);
if (!roots.length) {
  console.log("Usage: node scripts/checkGitCase.mjs src tests   (run from the backend folder)");
  process.exit(1);
}

// Exactly what a Linux server will receive: git's own spelling of every file
const tracked = execFileSync("git", ["ls-files", "-z", "--", "."], { encoding: "utf8" }).split("\0").filter(Boolean);
const exact = new Set(tracked);
const spelledByGit = new Map(tracked.map((p) => [p.toLowerCase(), p]));

const importRe = /(?:\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\1/g;
const rel = (p) => path.relative(process.cwd(), p).split(path.sep).join("/");

let problems = 0;
const report = (msg) => {
  problems++;
  console.log(msg);
};

const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(m?js|jsx)$/.test(e.name)) files.push(p);
  }
};
roots.forEach(walk);

for (const file of files) {
  if (!exact.has(rel(file))) {
    const git = spelledByGit.get(rel(file).toLowerCase());
    report(git ? `${rel(file)}: git spells this file "${git}"` : `${rel(file)}: this file is NOT tracked by git, so it will be missing when deployed`);
  }
  for (const m of fs.readFileSync(file, "utf8").matchAll(importRe)) {
    const target = rel(path.resolve(path.dirname(file), m[2]));
    if (exact.has(target)) continue;
    const git = spelledByGit.get(target.toLowerCase());
    report(
      git
        ? `${rel(file)}: imports "${m[2]}", but git spells it "${git}"`
        : `${rel(file)}: imports "${m[2]}", which git does not track`,
    );
  }
}

console.log(problems ? `\n${problems} problem(s) found` : "Every file and import matches what git has");
process.exit(problems ? 1 : 0);