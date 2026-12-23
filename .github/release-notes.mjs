// Print the CHANGELOG.md section of one version. Fails when the section is missing or empty.
import { readFileSync } from "node:fs";

const version = (process.argv[2] ?? "").replace(/^v/, "");
const parts = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8").split(/^## /m);
const body = parts.find((p) => p.startsWith(`[${version}]`))?.split("\n").slice(1).join("\n").trim();
if (!body) {
  console.error(`CHANGELOG.md has no notes for ${version}`);
  process.exit(1);
}
console.log(body);
