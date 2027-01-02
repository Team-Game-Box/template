// Game rules for "Fastest Finger". Runs only in the HOST's browser.
//
// The pattern every Team Game Box game follows:
//   1. Everything the game needs lives in the room STATE (see GameState).
//      The host writes it, Team Game Box stores it and sends it to everyone.
//   2. Players never change the state. They send ACTIONS to the host
//      (room.sendToHost), the host applies the rules and updates the state.
//   3. If the host disappears, Team Game Box makes someone else the host. The new host
//      reads the state and continues — so never keep important data only in
//      local variables. Timers are re-created from the state (resume()).
//   4. The host keeps its own copy of the state and changes it immediately.
//      room.state is updated only when the server confirms a change, so two
//      actions arriving at once would both see the old room.state.

import { applyMergePatch, type Json, type Room } from "@team-game-box/sdk";

export const ROUNDS = 5;
const MIN_WAIT_MS = 1500;
const MAX_WAIT_MS = 4000;
const RESULT_MS = 2500;

export type Phase = "lobby" | "waiting" | "go" | "result" | "over";

/** The whole game, as stored in the room state. Plain JSON only. */
export interface GameState {
  phase: Phase;
  round: number;
  /** Score per player id. An object with keys, not an array: small patches. */
  scores: Record<string, number>;
  /** When the "GO!" signal fires, in host time (ms since epoch). */
  goAt: number | null;
  /** Who won the last round, or who pressed too early. */
  lastWinner: string | null;
  lastFoul: string | null;
}

/** What players send to the host. */
export type Action = { type: "start" } | { type: "press" };

export const initialState = (): GameState => ({
  phase: "lobby",
  round: 0,
  scores: {},
  goAt: null,
  lastWinner: null,
  lastFoul: null,
});

/** Read the state safely: the room may be fresh (empty object). */
export function readState(room: Room): GameState {
  const state = room.state as Partial<GameState> | null;
  return { ...initialState(), ...(state ?? {}) };
}

/**
 * The host side of the game. Create it when you become the host,
 * call stop() when you stop being the host.
 */
export class HostGame {
  private room: Room;
  /** The host's own copy: the source of truth while I am the host. */
  private state: GameState;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(room: Room) {
    this.room = room;
    this.state = readState(room); // continue from where the previous host stopped
    this.resume();
  }

  /** An action arrived from a player (or from the host itself). */
  handle(playerId: string, action: Action): void {
    const state = this.state;

    if (action.type === "start" && (state.phase === "lobby" || state.phase === "over")) {
      this.update({ ...initialState(), phase: "waiting", round: 1, goAt: this.randomGoAt() });
      this.resume();
    }

    if (action.type === "press") {
      if (state.phase === "waiting") {
        // Too early: lose a point, the round goes on.
        this.update({ scores: { [playerId]: (state.scores[playerId] ?? 0) - 1 }, lastFoul: playerId });
      } else if (state.phase === "go") {
        // First press after GO wins. Later presses arrive in "result" and are ignored.
        this.update({
          phase: "result",
          scores: { [playerId]: (state.scores[playerId] ?? 0) + 1 },
          lastWinner: playerId,
        });
        this.resume();
      }
    }
  }

  /**
   * Re-create timers from the state. Called on start and whenever the phase
   * changes — and by a NEW host, which is how the game survives host changes.
   */
  resume(): void {
    this.clearTimer();
    const state = this.state;

    if (state.phase === "waiting") {
      const wait = Math.max(0, (state.goAt ?? Date.now()) - Date.now());
      this.later(wait, () => this.update({ phase: "go", lastWinner: null, lastFoul: null }));
    } else if (state.phase === "result") {
      this.later(RESULT_MS, () => {
        const now = this.state;
        if (now.round >= ROUNDS) this.update({ phase: "over", goAt: null });
        else {
          this.update({ phase: "waiting", round: now.round + 1, goAt: this.randomGoAt() });
          this.resume();
        }
      });
    }
  }

  stop(): void {
    this.clearTimer();
  }

  /**
   * Connection came back. Changes made while offline did not reach the
   * server, so send the whole state once.
   */
  resync(): void {
    this.room.setState(this.state as unknown as Json);
  }

  /**
   * Change part of the state: locally at once, on the server as a patch.
   * Only the changed fields travel over the network.
   */
  private update(patch: Partial<GameState>): void {
    this.state = applyMergePatch(this.state as unknown as Json, patch as unknown as Json) as unknown as GameState;
    this.room.updateState(patch as unknown as Json);
  }

  private randomGoAt(): number {
    return Date.now() + MIN_WAIT_MS + Math.random() * (MAX_WAIT_MS - MIN_WAIT_MS);
  }

  private later(ms: number, run: () => void): void {
    this.timer = setTimeout(() => {
      this.timer = null;
      run();
    }, ms);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
