// pnpm sdk:update — download the latest TGB SDK into src/tgb/.
import { writeFileSync } from "node:fs";
import { tgbUrl } from "./lib.mjs";

const FILES = ["tgb", "room", "http", "events", "merge-patch", "storage", "leaderboards"];
for (const file of FILES) {
  for (const ext of [".js", ".d.ts"]) {
    const response = await fetch(`${tgbUrl()}/sdk/${file}${ext}`);
    if (!response.ok) throw new Error(`cannot download ${file}${ext}: ${response.status}`);
    writeFileSync(`src/tgb/${file}${ext}`, await response.text());
  }
}
console.log(`SDK updated from ${tgbUrl()}/sdk/`);
