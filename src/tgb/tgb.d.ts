import { Room } from "./room.ts";
import { GameStorage } from "./storage.ts";
import { Leaderboards } from "./leaderboards.ts";
export { TgbError } from "./http.ts";
export { Room } from "./room.ts";
export type { ConnectionStatus, CloseReason, HostChangeReason, Recipient, RoomEvents, RoomPlayer, RoomSettings } from "./room.ts";
export { GameStorage, Collection, type StoredDocument, type FindQuery, type FieldCondition } from "./storage.ts";
export { Leaderboards, Leaderboard, type LeaderboardEntry, type SubmitResult, type TopOptions } from "./leaderboards.ts";
export { applyMergePatch, createMergePatch, type Json } from "./merge-patch.ts";
export declare const DEFAULT_URL = "https://tgb.kovalev.app";
export interface ConnectOptions {
    /** The game's public key (`tgb_pk_...`). */
    key: string;
    /** TGB address. https://tgb.kovalev.app by default. */
    url?: string;
    /** Where to remember the player between runs. localStorage by default, memory in Node. */
    storage?: KeyValueStorage;
}
/** Key-value storage, like localStorage. */
export interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export interface GameInfo {
    id: string;
    name: string;
    /** Whether the game has rooms, and in which mode. The SDK takes care of it. */
    roomMode: "server" | "p2p" | null;
}
export interface PlayerInfo {
    id: string;
    name: string;
}
export interface CreateRoomOptions {
    /** How many players can join. */
    maxPlayers?: number;
    /** After how many seconds a missing host is replaced. 60 by default. */
    hostTimeoutSeconds?: number;
    /** Initial state. */
    state?: unknown;
}
export declare class TGB {
    readonly game: GameInfo;
    /** Game storage (collections from `features.storage`). */
    readonly storage: GameStorage;
    /** Leaderboards (from `features.leaderboards`). */
    readonly leaderboards: Leaderboards;
    private readonly http;
    private readonly local;
    private me;
    private constructor();
    /** Connect to TGB: check the key and read the game settings. */
    static connect(options: ConnectOptions): Promise<TGB>;
    /** The current player, if there is one (for example, from last time). */
    get currentPlayer(): PlayerInfo | null;
    /**
     * An anonymous player. If this browser already has a player with this name and
     * the server remembers them, returns that player; otherwise creates a new one.
     */
    player(name: string): Promise<PlayerInfo>;
    /** Create a new player, even if this browser already has one. */
    newPlayer(name: string): Promise<PlayerInfo>;
    /** Create a room. I am its host. */
    createRoom(options?: CreateRoomOptions): Promise<Room>;
    /** Join a room by its code (or come back to it after a page reload). */
    joinRoom(code: string): Promise<Room>;
    /** The code of the room the player was in last (to come back after a reload). */
    lastRoomCode(): string | null;
    /** Forget the last room (for example, the player chose to leave it). */
    forgetLastRoom(): void;
    private enter;
    /** Check before the request, so as not to take a place in the room for nothing. */
    private requireSupportedRooms;
    private requirePlayer;
    /** Storage key: server address + game. A player of one server is never sent to another. */
    private storageKey;
}
