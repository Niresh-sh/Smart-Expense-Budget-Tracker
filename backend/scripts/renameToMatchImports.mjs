import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const roots = process.argv.slice(2);
if (!roots.length) {
  console.log("Usage: node scripts/renameToMatchImports.mjs src tests");
  process.exit(1);
}

const importRe = /(?:\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\1/g;

function listFiles() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "fixtures") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?js|jsx)$/.test(e.name)) out.push(p);
    }
  };
  roots.forEach(walk);
  return out;
}

// Case-only renames need two steps on Windows. git mv keeps the repository's own spelling in sync.
function rename(from, to) {
  const tmp = `${to}.__tmp_rename`;
  for (const [a, b] of [[from, tmp], [tmp, to]]) {
    if (spawnSync("git", ["mv", a, b], { stdio: "pipe" }).status !== 0) fs.renameSync(a, b); // untracked: plain rename
  }
  console.log(`renamed ${path.relative(process.cwd(), from)} -> ${path.relative(process.cwd(), to)}`);
}

// Does one rename, then returns true so the caller rescans (paths below a renamed folder change)
function pass() {
  const files = listFiles();
  const spellings = new Map(); // lowercase target -> every spelling that imports ask for
  for (const file of files) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(importRe)) {
      const target = path.resolve(path.dirname(file), m[2]);
      const set = spellings.get(target.toLowerCase()) ?? new Set();
      set.add(target);
      spellings.set(target.toLowerCase(), set);
    }
  }
  for (const [, set] of spellings) {
    if (set.size > 1) console.log(`CONFLICT: imports spell this path differently, fix them by hand: ${[...set].join("  |  ")}`);
  }

  for (const file of files) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(importRe)) {
      if (spellings.get(path.resolve(path.dirname(file), m[2]).toLowerCase()).size > 1) continue;
      let current = path.dirname(file);
      for (const part of m[2].split("/")) {
        if (part === ".") continue;
        if (part === "..") { current = path.dirname(current); continue; }
        const real = (fs.existsSync(current) ? fs.readdirSync(current) : []).find((e) => e.toLowerCase() === part.toLowerCase());
        if (!real) { break; } // a missing file is for the checker to report
        if (real !== part) { rename(path.join(current, real), path.join(current, part)); return true; }
        current = path.join(current, part);
      }
    }
  }
  return false;
}

for (let i = 0; i < 200 && pass(); i++);
console.log("Done. Run: node scripts/checkCase.mjs src");