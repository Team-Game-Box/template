# Building a game on Team Game Box — guide for AI agents

This project is a multiplayer browser game on **Team Game Box (TGB)**, a platform for team and party games. Team Game Box gives the game rooms, anonymous players, a shared room state and real-time messages. There is no game server to write: the game's rules run in the browser of the room's **host**.

Read this file before changing the game. Use the `tgb` MCP server (`https://tgb.kovalev.app/mcp`: `tgb_docs`, `tgb_check_state`, and with the game key `tgb_game_info`, `tgb_inspect_room`) when you need details or live data.

## Project layout

| Path | What |
|---|---|
| `src/game.ts` | Game rules (host side) and the state type. Start here |
| `src/main.ts` | UI and wiring: connect, lobby, render from state |
| `src/strings.ts` | Interface texts, Russian and English (`t("key")`) |
| `src/style.css` | Styles |
| `@team-game-box/sdk` | Team Game Box SDK from npm (`pnpm update @team-game-box/sdk` refreshes it) |
| `scripts/` | `register` (get keys), `origins` (allow sites) |
| `.env.local` | `VITE_TGB_KEY` (public key), `VITE_TGB_URL`. Created by `pnpm register` |
| `.tgb/secret.json` | Secret key. Never import it in `src/`, never commit it |

Package manager: **pnpm** (`pnpm install`, `pnpm <script>`, `pnpm dlx` instead of npx).

Commands: `pnpm dev` (Vite dev server on http://localhost:5173), `pnpm build`, `pnpm check` (types).

## The model: how a Team Game Box game works

1. **Players and rooms.** `TGB.connect` already makes an anonymous player with an issued name ("Brave Fox 4821", remembered in the browser), so the game needs no name field and plays at once. `tgb.player(name)` replaces the name if your game asks for one; `tgb.player.name`, `tgb.on("player:change")` tell who plays. The SDK draws the profile badge, the sign-in panel and the rating card itself (see README "Players, sign-in and ratings"): do not add a sign-in button. The game asks for a rating with `tgb.review.suggest()` where it fits (the results screen; the `ASK_FOR_RATING` constant in `src/main.ts` turns it off), never on a timer. `tgb.createRoom()` / `tgb.joinRoom(code)` returns a `Room` with a 4-letter code. The first player becomes the host.
2. **State.** `room.state` is one JSON value shared by the room. Only the host changes it: `room.setState(state)` or `room.updateState(patch)` (JSON Merge Patch: objects merge, `null` deletes a field, arrays are replaced whole). Everyone gets `room.on("state", state => ...)` when it changes. The first `state` and `players` events fire inside `createRoom` / `joinRoom`, before you can subscribe, so render once from `room.state` and `room.players` yourself (see `enter()` in `src/main.ts`).
3. **Actions.** Players never change the state. They send actions to the host: `room.sendToHost({ type: "move", ... })`. The host gets `room.on("message", (data, from) => ...)`, applies the rules and updates the state. `room.send(data, to)` sends to `"all"`, a player id or a list of ids.
4. **Host changes.** If the host closes the tab, after `hostTimeoutSeconds` (default 60) Team Game Box makes another player the host (`room.on("host", ...)`, `room.isHost`). The new host must continue from `room.state`.

## Rules to follow

- **Host-authoritative.** All game logic in a host-only class (see `HostGame` in `src/game.ts`). Create it when `room.isHost` becomes true, stop it when it becomes false. The host handles its own actions directly instead of sending them to itself.
- **Everything a new host needs is in the state.** Phase, round, scores, timers' deadlines, whose turn it is. Nothing important only in local variables or closures.
- **Timers come from the state.** Store deadlines as timestamps (`goAt`, `deadline`) and re-create timers from the state in a `resume()` method, which the new host calls.
- **The host keeps a local copy of the state.** `room.state` changes only when the server confirms an update, so two actions arriving at once would both read the old value. Change the local copy immediately and send the patch (see `update()` in `game.ts`). On reconnect send the full state once (`resync()`).
- **Render from state only.** UI = function of `room.state`, `room.players`, `room.me`, `room.isHost`. Re-render on `state`, `players`, `host`, `connection` events.
- **`null` deletes a field.** In a patch `{ deadline: null }` removes `deadline` on every other player. Always read the state merged with defaults (see `readState()` in `game.ts`), never assume a null field exists.
- **Growing lists are objects with keys**, not arrays: `{ moves: { "12": move } }`. A patch to an object sends one entry; a changed array is sent whole.
- **No secrets from players.** Team Game Box is for friends and teams, there is no anti-cheat. Players' browsers can read the state; hide things in the UI, not from the network.
- **Never use the secret key in `src/`.** Only `VITE_TGB_KEY` (public) goes to the browser.
- **Handle errors by `error.code`** (`TgbError`): `room_not_found`, `room_full`, `kicked`, `not_host`, `state_too_large`, `too_many_messages`, `network`. Messages are English and human-readable.

## Limits (defaults; exact values: `tgb_game_info`)

| Limit | Value | What it means for the design |
|---|---|---|
| Room state | 2 MB | Validate a worst-case state with `tgb_check_state`. Large data (drawings) must be bounded per game |
| Players per room | 32 | `createRoom({ maxPlayers })` can lower it |
| Open rooms per game | See `limits.max_rooms` | Depends on the server. Rooms with no connections are deleted after 15 minutes by default; `createRoom({ emptyTimeoutSeconds })` sets 60 to 1800 seconds |
| WebSocket messages | 300 per second per connection | Batch frequent updates (e.g. send drawing points every 30–50 ms, not per pointer event) |
| HTTP requests | 3000 per minute per key | The public key is shared by all players of the game |
| Host timeout | 10–600 s, default 60 | Shorter = faster takeover, but a phone switching apps loses host sooner. 20–30 s works well for party games |

Real-time games (10–30 updates per second) are fine: send small patches or messages, not the whole state.

## Testing

- Open the dev server in two or three browser windows (or one normal + one private window: each is a separate player).
- Check: join by code and by invite link; reload a page mid-game (the player returns); close the host's window and wait for the host timeout (the game continues with a new host); start a second game.
- `tgb_inspect_room` with the room code shows the live state, players and host.

## Publishing on Vercel

1. `pnpm dlx vercel` (first time: log in, accept defaults; Vercel detects Vite).
2. In the Vercel project settings add environment variables `VITE_TGB_KEY` (and `VITE_TGB_URL` if not default), then `pnpm dlx vercel --prod`.
3. Allow the site: `pnpm origins https://<project>.vercel.app` (or the `tgb_set_allowed_origins` MCP tool).

Docs: https://tgb.kovalev.app/docs/sdk/ · API: https://tgb.kovalev.app/docs/api/
