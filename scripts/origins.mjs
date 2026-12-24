// npm run origins                                   show allowed sites
// npm run origins -- https://my-game.vercel.app     allow a site (keeps the existing ones)
// npm run origins -- --remove https://old.site      remove a site
// The public key works only from these sites (and from non-browser clients).
import { api, readSecret } from "./lib.mjs";

const { secret_key: key } = readSecret();
const { game } = await api("/v1/games/me", { key });
let origins = [...game.allowed_origins];

const args = process.argv.slice(2);
const remove = args[0] === "--remove";
const sites = (remove ? args.slice(1) : args).map((site) => site.replace(/\/+$/, ""));

if (sites.length) {
  origins = remove ? origins.filter((o) => !sites.includes(o)) : [...new Set([...origins, ...sites])];
  await api("/v1/games/me", { method: "PATCH", key, body: { allowed_origins: origins } });
}
console.log("Allowed sites:");
for (const origin of origins) console.log("  " + origin);
if (!origins.length) console.log("  (any site)");
