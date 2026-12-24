// UI and wiring for "Fastest Finger". Rules live in game.ts.
//
// Flow: connect to TGB → pick a name → create or join a room → play.
// Everyone renders from room.state. Only the host runs HostGame.

import { TGB, TgbError, type Room } from "@team-game-box/sdk";
import { HostGame, ROUNDS, readState, type Action, type GameState } from "./game.ts";

const KEY = import.meta.env.VITE_TGB_KEY as string | undefined;
const URL_ = (import.meta.env.VITE_TGB_URL as string | undefined) || "https://tgb.kovalev.app";

const $app = document.getElementById("app")!;
let tgb: TGB;
let room: Room | null = null;
let host: HostGame | null = null;

// ---------- start ----------

async function start(): Promise<void> {
  if (!KEY || KEY.startsWith("tgb_pk_...")) {
    return showMessage("No TGB key yet. Run <code>pnpm register</code>, then restart <code>pnpm dev</code>.");
  }
  try {
    tgb = await TGB.connect({ key: KEY, url: URL_ });
  } catch (error) {
    return showMessage(`Cannot connect to TGB: ${errorText(error)}`);
  }

  // Came back after a reload, or opened an invite link?
  const fromLink = new URLSearchParams(location.search).get("room");
  const last = tgb.lastRoomCode();
  if (tgb.currentPlayer && (fromLink ?? last)) {
    try {
      return enter(await tgb.joinRoom((fromLink ?? last)!));
    } catch {
      tgb.forgetLastRoom();
    }
  }
  showLobby(fromLink);
}

// ---------- lobby: name, create, join ----------

function showLobby(code: string | null): void {
  $app.innerHTML = `
    <h1>Fastest Finger</h1>
    <p class="muted">Press the button as soon as it turns green. ${ROUNDS} rounds.</p>
    <form id="form" class="card">
      <input id="name" placeholder="Your name" maxlength="30" required value="${escape(tgb.currentPlayer?.name ?? "")}">
      <input id="code" placeholder="Room code (to join)" maxlength="4" value="${escape(code ?? "")}">
      <div class="row">
        <button type="submit" data-action="join">Join</button>
        <button type="submit" data-action="create" class="primary">Create a room</button>
      </div>
    </form>`;

  const form = document.getElementById("form") as HTMLFormElement;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const action = ((event as SubmitEvent).submitter as HTMLButtonElement).dataset.action;
    const name = (document.getElementById("name") as HTMLInputElement).value;
    const roomCode = (document.getElementById("code") as HTMLInputElement).value.trim();
    try {
      await tgb.player(name);
      enter(action === "join" ? await tgb.joinRoom(roomCode) : await tgb.createRoom());
    } catch (error) {
      alert(errorText(error));
    }
  };
}

// ---------- the room ----------

function enter(joined: Room): void {
  room = joined;
  history.replaceState(null, "", `?room=${room.code}`);

  room.on("state", render);
  room.on("players", render);
  room.on("host", () => {
    followHost();
    render();
  });
  room.on("message", (data, from) => host?.handle(from, data as Action));
  room.on("connection", (status) => {
    if (status === "online") host?.resync();
    render();
  });
  room.on("closed", () => {
    host?.stop();
    host = null;
    room = null;
    history.replaceState(null, "", location.pathname);
    showLobby(null);
  });
  room.on("error", (error) => console.warn("TGB:", error.code, error.message));

  followHost();
  render();
}

/** Run the rules if TGB says I am the host; stop if I am not anymore. */
function followHost(): void {
  if (!room) return;
  if (room.isHost && !host) host = new HostGame(room);
  if (!room.isHost && host) {
    host.stop();
    host = null;
  }
}

/** Send an action: the host handles its own actions directly. */
function act(action: Action): void {
  if (!room) return;
  if (host) host.handle(room.me, action);
  else room.sendToHost(action);
}

function render(): void {
  if (!room) return;
  const state = readState(room);
  const players = room.players
    .map((player) => {
      const crown = player.id === room!.host ? " 👑" : "";
      const away = player.online ? "" : " (away)";
      return `<li><span>${escape(player.name)}${crown}${away}</span><b>${state.scores[player.id] ?? 0}</b></li>`;
    })
    .join("");

  $app.innerHTML = `
    <header class="row">
      <span>Room <b class="code">${room.code}</b></span>
      <button id="invite">Copy invite link</button>
      <button id="leave">Leave</button>
    </header>
    ${room.connection === "online" ? "" : `<p class="warn">Reconnecting…</p>`}
    <section class="card stage">${stage(state)}</section>
    <ul class="card players">${players}</ul>`;

  document.getElementById("invite")!.onclick = () =>
    navigator.clipboard.writeText(`${location.origin}${location.pathname}?room=${room!.code}`);
  document.getElementById("leave")!.onclick = () => room?.leave();
  document.getElementById("start")?.addEventListener("click", () => act({ type: "start" }));
  document.getElementById("press")?.addEventListener("pointerdown", () => act({ type: "press" }));
}

function stage(state: GameState): string {
  const name = (id: string | null) => escape(room!.players.find((p) => p.id === id)?.name ?? "someone");
  switch (state.phase) {
    case "lobby":
      return room!.isHost
        ? `<p>Invite friends, then</p><button id="start" class="primary big">Start</button>`
        : `<p>Waiting for the host to start…</p>`;
    case "waiting":
      return `<p>Round ${state.round}/${ROUNDS}. Wait for green…${state.lastFoul ? ` ${name(state.lastFoul)} was too early: −1` : ""}</p>
              <button id="press" class="big wait">Wait…</button>`;
    case "go":
      return `<p>Round ${state.round}/${ROUNDS}</p><button id="press" class="big go">PRESS!</button>`;
    case "result":
      return `<p class="big-text">${name(state.lastWinner)} was the fastest!</p>`;
    case "over": {
      const best = Object.entries(state.scores).sort((a, b) => b[1] - a[1])[0];
      return `<p class="big-text">${best ? `${name(best[0])} wins!` : "Game over"}</p>
              ${room!.isHost ? `<button id="start" class="primary big">Play again</button>` : ""}`;
    }
  }
}

// ---------- helpers ----------

function showMessage(html: string): void {
  $app.innerHTML = `<h1>Fastest Finger</h1><p class="card">${html}</p>`;
}

function errorText(error: unknown): string {
  if (error instanceof TgbError) return `${error.message} (${error.code})`;
  return String(error);
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

start();
