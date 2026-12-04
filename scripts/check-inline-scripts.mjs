import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
let checked = 0;

for (let index = 0; index < scripts.length; index += 1) {
  const [, attributes, source] = scripts[index];
  if (/\bsrc\s*=/i.test(attributes)) continue;
  if (/\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attributes)) continue;
  if (!source.trim()) continue;

  try {
    new Function(source);
    checked += 1;
  } catch (error) {
    console.error("Inline script " + (index + 1) + " failed to compile: " + error.message);
    process.exitCode = 1;
  }
}

if (process.exitCode) process.exit(process.exitCode);
if (checked === 0) {
  console.error("No inline JavaScript scripts were checked.");
  process.exit(1);
}
console.log("Validated " + checked + " inline JavaScript scripts in mobile-app/index.html.");
