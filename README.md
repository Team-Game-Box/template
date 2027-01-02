# TGB game template

English · [Русский](README.ru.md)

A starter for a multiplayer browser game on **[TGB (Team Game Box)](https://tgb.kovalev.app)**: rooms by code, anonymous players, shared state, real-time messages and host handover — no game server to write. Comes with a working example game (**Fastest Finger**), Vite + TypeScript, and everything an AI coding agent needs to help you build your own game within the platform limits.

## What's inside

| | |
|---|---|
| `src/game.ts`, `src/main.ts` | The example game: rules (host side) and UI. Replace with yours |
| `@team-game-box/sdk` | TGB SDK (typed), an npm dependency. `pnpm update @team-game-box/sdk` refreshes it |
| `scripts/` | `pnpm register` (get keys), `pnpm origins` (allow your site) |
| `AGENTS.md`, `CLAUDE.md` | Platform knowledge for AI agents (Codex, Claude Code, Cursor, …) |
| `.claude/skills/tgb-game/` | Claude Code skill: step-by-step game building workflow |

## 1. Set up

Needs Node.js 20+.

```sh
pnpm install
pnpm register "My Game"   # registers the game on TGB, saves the keys
pnpm dev                     # http://localhost:5173
```

`pnpm register` writes:
- `.env.local` → `VITE_TGB_KEY`, the **public** key. It goes into the browser; that is fine and expected.
- `.tgb/secret.json` → the **secret** key. Keep it private: never import it in `src/`, never commit it (`.tgb/` is in `.gitignore`).

Open http://localhost:5173 in two or three windows (a private window is another player), create a room in one and join with the code in the others.

### Players, sign-in and ratings

The example game has no name field and no "Sign in" button. Whoever opens the page is an **anonymous player with an issued name** ("Brave Fox 4821") and plays at once; the play time counts from the first second. What the SDK draws for you (a Shadow DOM, your CSS does not touch it):

- **Profile badge** in the top right corner: the name with "Change", "Save name and progress" (signs in with a fingerprint or Face ID), "Sign out". Remove it with `TGB.connect({ ui: { profile: "none" } })` and show `tgb.player.name` yourself.
- **Sign-in panel**, drawn on the page when the person taps the badge or a rating card. Games on their own domain get the TGB window instead; you change nothing.
- **Rating card** on the results screen. One line in `src/main.ts` calls `tgb.review.suggest()` when a game ends:

```ts
const ASK_FOR_RATING = true; // false: the game never asks (players can still rate on the TGB site)
```

  `suggest()` shows nothing unless it makes sense (played long enough, not rated yet, not declined in this session); there are no timers and no automatic requests. To ask somewhere else, call `tgb.review.suggest()` from that place; for your own button use `tgb.review.open()`. To draw the card yourself, pass `ui: { review: "none" }` to `connect` and build it from `tgb.review.status()`. The rating itself is always written by the TGB widget, never by your code.

Texts are in `src/strings.ts` (Russian and English, the browser language, `?lang=ru` or `?lang=en` overrides). The lobby: **Play** when the link has a room code (it is filled in), **Create a room**, the code field behind "I have a code". In the room **Invite** is the main button.

> **Temporary:** until SDK 0.7.0 is on npm, `package.json` takes the SDK from git (a fixed commit) and `pnpm-workspace.yaml` lets pnpm build it. After the release: set `"@team-game-box/sdk": "^0.7.0"` and delete `pnpm-workspace.yaml`.

## 2. Build your game with an AI agent

The agent files are already in place:
- **Claude Code**: open the project and ask, e.g. *"Turn this into a drawing-and-guessing game for up to 8 players"*. `CLAUDE.md`, the `tgb-game` skill and the `tgb` MCP server (`.mcp.json`) load automatically (approve the MCP server when asked).
- **Codex**: reads `AGENTS.md`; the MCP server is in `.codex/config.toml`.
- **Other agents** (Cursor, …): point them to `AGENTS.md` and add the MCP server `https://tgb.kovalev.app/mcp` ([how](https://tgb.kovalev.app/docs/sdk/agents)).

The MCP server is hosted by TGB, nothing runs locally. Docs and the state checker need no key. For `tgb_game_info`, `tgb_inspect_room` and `tgb_set_allowed_origins`, export the key before starting the agent: `export TGB_GAME_KEY=<VITE_TGB_KEY from .env.local>` (the secret key from `.tgb/secret.json` also allows `tgb_set_allowed_origins`). With Codex, also uncomment the `bearer_token_env_var` line in `.codex/config.toml`.

The MCP tools: `tgb_docs` (SDK/API/patterns), `tgb_game_info` (limits), `tgb_check_state` (will this state fit?), `tgb_inspect_room` (live room by code), `tgb_set_allowed_origins`.

## 3. Publish on Vercel

```sh
pnpm dlx vercel                      # first deploy: log in, accept the defaults (Vite is detected)
```

In the Vercel project → *Settings → Environment Variables* add `VITE_TGB_KEY` with the value from `.env.local` (and `VITE_TGB_URL` if you changed it). Then:

```sh
pnpm dlx vercel --prod
pnpm origins https://<your-project>.vercel.app   # allow the site to use your public key
```

Any static hosting works the same way: `pnpm build`, upload `dist/`, allow the site with `pnpm origins`.

## Limits

Room state up to 2 MB, up to 32 players per room, 50 open rooms per game, 300 WebSocket messages per second per connection, 3000 HTTP requests per minute per key. Exact values for your game: `tgb_game_info`. How to design within them: `AGENTS.md`.

## Docs

- SDK: https://tgb.kovalev.app/docs/sdk/
- API: https://tgb.kovalev.app/docs/api/
