// pnpm register "My Game"
// Registers the game on Team Game Box and saves the keys:
//   .env.local          VITE_TGB_KEY = public key (goes to the browser, that's fine)
//   .tgb/secret.json    secret key (stays on your machine; .tgb/ is in .gitignore)
import { existsSync, writeFileSync } from "node:fs";
import { api, readEnv, tgbUrl, writeSecret, SECRET_FILE, ENV_FILE } from "./lib.mjs";

const name = process.argv[2] || "My Team Game Box game";

if (existsSync(SECRET_FILE)) {
  console.error(`${SECRET_FILE} already exists: this project is registered. Delete it to register a new game.`);
  process.exit(1);
}

const registered = await api("/v1/games", {
  method: "POST",
  body: {
    name,
    features: { rooms: "server" },
    // The dev server. Add your production site later: pnpm origins https://my-game.vercel.app
    allowed_origins: ["http://localhost:5173", "http://127.0.0.1:5173"],
  },
});

writeSecret({ url: tgbUrl(), game_id: registered.game.id, secret_key: registered.secret_key });
const env = { ...readEnv(), VITE_TGB_KEY: registered.public_key, VITE_TGB_URL: tgbUrl() };
writeFileSync(ENV_FILE, Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");

console.log(`Registered "${registered.game.name}" (${registered.game.id}) on ${tgbUrl()}`);
console.log(`Public key → ${ENV_FILE}`);
console.log(`Secret key → ${SECRET_FILE} (keep it private, never put it in client code)`);
console.log(`Limits: ${JSON.stringify(registered.game.limits)}`);
console.log(`Agent tools (MCP): export TGB_GAME_KEY=${registered.public_key} before starting your agent`);
console.log(`Next: pnpm dev`);
