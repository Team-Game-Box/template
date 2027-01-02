// UI and wiring for "Fastest Finger". Rules live in game.ts.
//
// Flow: connect to TGB (the player is anonymous with an issued name, no sign-in needed)
// → create a room or join one (code from the invite link) → play → rating card at the end.
// Everyone renders from room.state. Only the host runs HostGame.
//
// Sign-in, the profile badge in the corner and the rating card come from the SDK's built-in
// interface. Nothing here draws them; see README "Players, sign-in and ratings".

import { TGB, TgbError, type Room } from "@team-game-box/sdk";
import { HostGame, ROUNDS, readState, type Action, type GameState } from "./game.ts";
import { errorTextFor, lang, t } from "./strings.ts";

/** Ask for a rating on the results screen. Set to false to never ask (players can still rate on the TGB site). */
const ASK_FOR_RATING = true;

const KEY = import.meta.env.VITE_TGB_KEY as string | undefined;
const URL_ = (import.meta.env.VITE_TGB_URL as string | undefined) || "https://tgb.kovalev.app";

const $app = document.getElementById("app")!;
// Two parts: `view` is redrawn on every change, `review` keeps the SDK's rating card alive between redraws.
$app.innerHTML = `<div id="view"></div><div id="review"></div>`;
const $view = document.getElementById("view")!;
const $review = document.getElementById("review")!;
let copiedTimer: number | undefined;
let copied = false;
let ratingAsked = false;
let tgb: TGB;
let room: Room | null = null;
let host: HostGame | null = null;

// ---------- start ----------

async function start(): Promise<void> {
  if (!KEY || KEY.startsWith("tgb_pk_...")) {
    return showMessage(t("noKey"));
  }
  try {
    tgb = await TGB.connect({ key: KEY, url: URL_, lang });
  } catch (error) {
    return showMessage(`${t("cannotConnect")}: ${errorText(error)}`);
  }
  // The name can change (the profile badge renames, signing in replaces it): keep the lobby's line fresh.
  tgb.on("player:change", () => {
    const line = document.getElementById("me");
    if (line) line.textContent = tgb.player.name ?? "";
  });

  // Came back after a reload, or opened an invite link?
  const fromLink = new URLSearchParams(location.search).get("room");
  const last = tgb.lastRoomCode();
  // A reload inside the room (same code as the last one) goes back in. A link to another room
  // shows the lobby with the code filled in: the person taps "Play".
  const back = fromLink ? (fromLink.toUpperCase() === last ? last : null) : last;
  if (back) {
    try {
      return enter(await tgb.joinRoom(back));
    } catch (error) {
      tgb.forgetLastRoom();
      return showLobby(fromLink, errorText(error));
    }
  }
  showLobby(fromLink);
}

// ---------- lobby: play, create ----------

function showLobby(code: string | null, error = ""): void {
  const invited = code ? code.toUpperCase().slice(0, 4) : null;
  $view.innerHTML = `
    <h1>${t("title")}</h1>
    <p class="muted">${t("rules", { rounds: ROUNDS })}</p>
    <form id="form" class="card">
      ${invited ? `<p class="lead">${t("invitedTo")} <b class="code">${escape(invited)}</b></p>` : ""}
      <p class="muted me">${t("playingAs")} <b id="me">${escape(tgb.player.name ?? "")}</b></p>
      ${error ? `<p class="warn" role="alert">${escape(error)}</p>` : ""}
      <div class="stack">
        ${invited
          ? `<button type="submit" data-action="join" class="primary big">${t("play")}</button>
             <button type="submit" data-action="create">${t("createOwnRoom")}</button>`
          : `<button type="submit" data-action="create" class="primary big">${t("createRoom")}</button>
             <button type="button" id="havecode" class="link">${t("haveCode")}</button>`}
        <input id="code" hidden placeholder="${t("codePlaceholder")}" maxlength="4" autocomplete="off" autocapitalize="characters"
          value="${escape(invited ?? "")}" aria-label="${t("codePlaceholder")}">
        ${invited ? "" : `<button type="submit" data-action="join" id="join" class="primary" hidden>${t("play")}</button>`}
      </div>
      <p class="muted small">${t("noRegistration")}</p>
    </form>`;

  const codeInput = document.getElementById("code") as HTMLInputElement;
  document.getElementById("havecode")?.addEventListener("click", () => {
    codeInput.hidden = false;
    (document.getElementById("join") as HTMLButtonElement).hidden = false;
    document.getElementById("havecode")!.hidden = true;
    codeInput.focus();
  });

  const form = document.getElementById("form") as HTMLFormElement;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const action = ((event as SubmitEvent).submitter as HTMLButtonElement).dataset.action;
    const roomCode = codeInput.value.trim().toUpperCase();
    if (action === "join" && !roomCode) return codeInput.focus();
    try {
      enter(action === "join" ? await tgb.joinRoom(roomCode) : await tgb.createRoom());
    } catch (error) {
      showLobby(action === "join" ? roomCode : code, errorText(error));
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
    $review.replaceChildren();
    ratingAsked = false;
    history.replaceState(null, "", location.pathname);
    showLobby(null);
  });
  room.on("error", (error) => console.warn("Team Game Box:", error.code, error.message));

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
      const me = player.id === room!.me ? ` <i class="muted">(${t("you")})</i>` : "";
      const away = player.online ? "" : ` <i class="muted">(${t("away")})</i>`;
      return `<li><span>${escape(player.name)}${crown}${me}${away}</span><b>${state.scores[player.id] ?? 0}</b></li>`;
    })
    .join("");

  $view.innerHTML = `
    <header class="row">
      <span>${t("room")} <b class="code">${room.code}</b></span>
      <button id="leave" class="link">${t("leave")}</button>
    </header>
    ${room.connection === "online" ? "" : `<p class="warn">${t("reconnecting")}</p>`}
    <section class="card stage">${stage(state)}</section>
    <ul class="card players">${players}</ul>`;

  document.getElementById("invite")?.addEventListener("click", copyInvite);
  document.getElementById("leave")!.onclick = () => room?.leave();
  document.getElementById("start")?.addEventListener("click", () => act({ type: "start" }));
  document.getElementById("press")?.addEventListener("pointerdown", () => act({ type: "press" }));

  // The end of the game is the moment to ask for a rating. The SDK decides whether it makes sense
  // (enough play time, not asked before, not declined) and draws its own card; once per game.
  if (state.phase === "over") {
    if (ASK_FOR_RATING && !ratingAsked) {
      ratingAsked = true;
      void tgb.review.suggest({ container: $review });
    }
  } else if (ratingAsked) {
    ratingAsked = false;
    $review.replaceChildren();
  }
}

/** Copy the invite link. The button keeps its size: both texts fit the same width (see .invite in style.css). */
function copyInvite(): void {
  if (!room) return;
  const url = `${location.origin}${location.pathname}?room=${room.code}${lang === "ru" ? "&lang=ru" : ""}`;
  void navigator.clipboard.writeText(url).catch(() => prompt(t("invite"), url));
  copied = true;
  clearTimeout(copiedTimer);
  copiedTimer = window.setTimeout(() => {
    copied = false;
    render();
  }, 1800);
  render();
}

function inviteButton(primary: boolean): string {
  return `<button id="invite" class="invite big${primary ? " primary" : ""}"><span>${copied ? t("copied") : t("invite")}</span>
    <span class="ghost" aria-hidden="true">${t(t("copied").length > t("invite").length ? "copied" : "invite")}</span></button>`;
}

function stage(state: GameState): string {
  const name = (id: string | null) => escape(room!.players.find((p) => p.id === id)?.name ?? t("someone"));
  switch (state.phase) {
    case "lobby": {
      // Inviting is the main thing until somebody has joined; then starting is.
      const alone = room!.players.length < 2;
      return room!.isHost
        ? `<p>${t("inviteFirst")}</p>
           <div class="stack">${inviteButton(alone)}<button id="start" class="big${alone ? "" : " primary"}">${t("start")}</button></div>`
        : `<p>${t("waitHost")}</p>${inviteButton(false)}`;
    }
    case "waiting":
      return `<p>${t("round", { round: state.round, rounds: ROUNDS })} ${t("waitGreen")}${state.lastFoul ? ` ${t("tooEarly", { name: name(state.lastFoul) })}` : ""}</p>
              <button id="press" class="big wait">${t("wait")}</button>`;
    case "go":
      return `<p>${t("round", { round: state.round, rounds: ROUNDS })}</p><button id="press" class="big go">${t("press")}</button>`;
    case "result":
      return `<p class="big-text">${t("fastest", { name: name(state.lastWinner) })}</p>`;
    case "over": {
      const best = Object.entries(state.scores).sort((a, b) => b[1] - a[1])[0];
      return `<p class="big-text">${best ? t("wins", { name: name(best[0]) }) : t("gameOver")}</p>
              ${room!.isHost ? `<button id="start" class="primary big">${t("playAgain")}</button>` : ""}`;
    }
  }
}

// ---------- helpers ----------

function showMessage(html: string): void {
  $view.innerHTML = `<h1>${t("title")}</h1><p class="card">${html}</p>`;
}

function errorText(error: unknown): string {
  if (error instanceof TgbError) return errorTextFor(error.code) ?? `${error.message} (${error.code})`;
  return String(error);
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

start();
