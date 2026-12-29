import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] ?? "src";
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(jsx?|mjs)$/.test(e.name)) files.push(p);
  }
})(root);

let bad = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
    const target = path.resolve(path.dirname(file), m[1]);
    const dir = path.dirname(target);
    // readdirSync returns the real names, and includes() compares them case-sensitively
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).includes(path.basename(target))) {
      console.log(`${file}: import "${m[1]}" does not match a file name exactly`);
      bad++;
    }
  }
}
console.log(bad ? `${bad} problem(s) found` : "All imports match exactly");
process.exit(bad ? 1 : 0);