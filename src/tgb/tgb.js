// SDK for TGB (Team Game Box).
//
//   import { TGB } from "@team-game-box/sdk";
//
//   const tgb = await TGB.connect({ key: "tgb_pk_..." });
//   await tgb.player("Ann");                 // anonymous player, remembered in this browser
//   const room = await tgb.createRoom();     // or tgb.joinRoom("KQZT")
//   room.on("state", (state) => render(state));
//   room.on("message", (data, from) => ...);
//   if (room.isHost) room.setState({ round: 1 });
//
// The SDK hides the details: where the state lives, how the connection works,
// reconnecting after the tab was in the background, and host changes.
import { Http, TgbError } from "./http.js";
import { Room } from "./room.js";
import { GameStorage } from "./storage.js";
import { Leaderboards } from "./leaderboards.js";
export { TgbError } from "./http.js";
export { Room } from "./room.js";
export { GameStorage, Collection } from "./storage.js";
export { Leaderboards, Leaderboard } from "./leaderboards.js";
export { applyMergePatch, createMergePatch } from "./merge-patch.js";
export const DEFAULT_URL = "https://tgb.kovalev.app";
export class TGB {
    game;
    /** Game storage (collections from `features.storage`). */
    storage;
    /** Leaderboards (from `features.leaderboards`). */
    leaderboards;
    http;
    local;
    me;
    constructor(http, game, local) {
        this.http = http;
        this.game = game;
        this.local = local;
        this.storage = new GameStorage(http);
        this.leaderboards = new Leaderboards(http, () => this.requirePlayer().token);
        this.me = readJson(local, this.storageKey("player"));
    }
    /** Connect to TGB: check the key and read the game settings. */
    static async connect(options) {
        const http = new Http(options.url ?? DEFAULT_URL, options.key);
        const answer = await http.request("/v1/games/me");
        const game = {
            id: answer.game.id,
            name: answer.game.name,
            roomMode: answer.game.features.rooms ?? null,
        };
        return new TGB(http, game, options.storage ?? defaultStorage());
    }
    /** The current player, if there is one (for example, from last time). */
    get currentPlayer() {
        return this.me && { id: this.me.id, name: this.me.name };
    }
    /**
     * An anonymous player. If this browser already has a player with this name and
     * the server remembers them, returns that player; otherwise creates a new one.
     */
    async player(name) {
        if (this.me) {
            try {
                const known = await this.http.request("/v1/players/me", { playerToken: this.me.token });
                if (known.name === name.trim() || !name.trim())
                    return known;
            }
            catch (error) {
                if (!(error instanceof TgbError) || error.code !== "unknown_player")
                    throw error;
            }
        }
        return this.newPlayer(name);
    }
    /** Create a new player, even if this browser already has one. */
    async newPlayer(name) {
        const created = await this.http.request("/v1/players", {
            method: "POST",
            body: { name },
        });
        this.me = { ...created.player, token: created.token };
        writeJson(this.local, this.storageKey("player"), this.me);
        return created.player;
    }
    /** Create a room. I am its host. */
    async createRoom(options = {}) {
        this.requireSupportedRooms();
        const me = this.requirePlayer();
        const snapshot = await this.http.request("/v1/rooms", {
            method: "POST",
            playerToken: me.token,
            body: {
                max_players: options.maxPlayers,
                host_timeout_seconds: options.hostTimeoutSeconds,
                state: options.state,
            },
        });
        return this.enter(snapshot);
    }
    /** Join a room by its code (or come back to it after a page reload). */
    async joinRoom(code) {
        this.requireSupportedRooms();
        const me = this.requirePlayer();
        const snapshot = await this.http.request(`/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
            method: "POST",
            playerToken: me.token,
        });
        return this.enter(snapshot);
    }
    /** The code of the room the player was in last (to come back after a reload). */
    lastRoomCode() {
        return this.local.getItem(this.storageKey("room"));
    }
    /** Forget the last room (for example, the player chose to leave it). */
    forgetLastRoom() {
        this.local.removeItem(this.storageKey("room"));
    }
    async enter(snapshot) {
        if (snapshot.mode === "p2p") {
            throw new TgbError("not_supported", "p2p rooms are not supported by this SDK version yet");
        }
        const me = this.requirePlayer();
        const room = new Room(this.http, me.token, me.id, snapshot);
        await room.open();
        this.local.setItem(this.storageKey("room"), room.code);
        room.on("closed", (reason) => {
            if (reason === "left" || reason === "kicked")
                this.forgetLastRoom();
        });
        return room;
    }
    /** Check before the request, so as not to take a place in the room for nothing. */
    requireSupportedRooms() {
        if (this.game.roomMode === null)
            throw new TgbError("no_rooms", "this game has no rooms enabled");
        if (this.game.roomMode === "p2p") {
            throw new TgbError("not_supported", "p2p rooms are not supported by this SDK version yet");
        }
    }
    requirePlayer() {
        if (!this.me)
            throw new TgbError("no_player", "call tgb.player(name) first");
        return this.me;
    }
    /** Storage key: server address + game. A player of one server is never sent to another. */
    storageKey(what) {
        return `tgb:${this.http.baseUrl}:${this.game.id}:${what}`;
    }
}
function defaultStorage() {
    try {
        if (typeof localStorage !== "undefined")
            return localStorage;
    }
    catch {
        // localStorage can be blocked (private mode, iframe): use memory then.
    }
    const memory = new Map();
    return {
        getItem: (key) => memory.get(key) ?? null,
        setItem: (key, value) => void memory.set(key, value),
        removeItem: (key) => void memory.delete(key),
    };
}
function readJson(storage, key) {
    try {
        const text = storage.getItem(key);
        return text ? JSON.parse(text) : null;
    }
    catch {
        return null;
    }
}
function writeJson(storage, key, value) {
    storage.setItem(key, JSON.stringify(value));
}
