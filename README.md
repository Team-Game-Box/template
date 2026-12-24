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
| `tools/tgb-mcp/` | MCP server: docs, your game's limits, state size checker, live room inspector |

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

## 2. Build your game with an AI agent

The agent files are already in place:
- **Claude Code**: open the project and ask, e.g. *"Turn this into a drawing-and-guessing game for up to 8 players"*. `CLAUDE.md`, the `tgb-game` skill and the `tgb` MCP server (`.mcp.json`) load automatically (approve the MCP server when asked).
- **Codex**: reads `AGENTS.md`; the MCP server is in `.codex/config.toml`.
- **Other agents**: point them to `AGENTS.md`, run the MCP server with `pnpm mcp`.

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

- SDK: https://tgb.kovalev.app/docs.html?doc=sdk
- API: https://tgb.kovalev.app/docs.html?doc=api
