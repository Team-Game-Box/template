---
name: tgb-game
description: Design, build or change a multiplayer game in this Team Game Box (TGB) project — new game idea, new rules, new phase, state changes, host logic, lobby, scoring, timers, real-time features, or debugging sync and host-handover problems. Use before writing game code here.
---

# Building a Team Game Box game

Follow these steps in order. Details and rules: `AGENTS.md`.

## 1. Understand the platform and limits

- Read `AGENTS.md` (or `tgb_docs` with topic `patterns`).
- Call `tgb_game_info` to get this game's limits. If it says there is no key, tell the user to run `pnpm register "Game name"` and restart `pnpm dev`.

## 2. Design the state before the code

Write down, as a TypeScript type in `src/game.ts`:
- the **phases** (lobby → … → over) and what moves the game between them;
- everything a **new host** would need to continue mid-game: round, turn, scores, deadlines as timestamps, per-player data keyed by player id;
- **actions** players send to the host (`{ type: ... }`).

Then build a realistic **worst-case** example (max players, last round, all data filled) and check it with `tgb_check_state`. Fix anything too big or any long growing array (turn it into an object keyed by index or id).

## 3. Write the host logic

In a host-only class like `HostGame`:
- keep a local copy of the state, change it immediately, send patches with `room.updateState`;
- validate every action: right phase, right player, allowed move; ignore anything else;
- timers only via deadlines in the state, re-created in `resume()`;
- `resync()` sends the full state after reconnect.

## 4. Write the UI

- Render purely from `room.state`, `room.players`, `room.me`, `room.isHost`. Render once right after `createRoom` / `joinRoom`: later events only report changes.
- Players send actions with `room.sendToHost(action)`; the host calls its `HostGame.handle` directly.
- Show who is the host, who is away (`player.online === false`), the room code and an invite link.

## 5. Check it

- `pnpm check` (types) and `pnpm build`.
- Play it in 2–3 browser windows: join by code and by link, reload mid-game, close the host's window and wait for the host timeout, play a second game.
- Debug live rooms with `tgb_inspect_room`.

## 6. Publish (when asked)

Vercel: `pnpm dlx vercel`, set `VITE_TGB_KEY` in the project's environment variables, `pnpm dlx vercel --prod`, then allow the site with `pnpm origins https://<site>` or `tgb_set_allowed_origins`.
