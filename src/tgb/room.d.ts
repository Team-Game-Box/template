import { Emitter } from "./events.ts";
import type { Http } from "./http.ts";
import { TgbError } from "./http.ts";
import { type Json } from "./merge-patch.ts";
export interface RoomPlayer {
    id: string;
    name: string;
    /** Whether the player is connected now (`false` in a background tab, but still in the room). */
    online: boolean;
}
export type HostChangeReason = "transferred" | "host_timed_out" | "host_left";
/** Connection status. */
export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "closed";
/** Why the room was closed for good. */
export type CloseReason = "left" | "kicked" | "replaced_by_new_connection" | "closed";
export interface RoomSettings {
    max_players: number;
    host_timeout_seconds: number;
}
export type RoomEvents = {
    /** The room state changed. Always the whole state: the SDK applies patches itself. */
    state: [state: Json];
    /** The player list changed: someone joined, left, went offline or came back. */
    players: [players: RoomPlayer[]];
    /** The host changed. */
    host: [hostId: string | null, reason: HostChangeReason];
    /** A message from a player (`from` is their id) or from the game server (`from` is "server"). */
    message: [data: Json, from: string];
    connection: [status: ConnectionStatus];
    /** The room was closed for good: left, kicked, or opened in another tab. */
    closed: [reason: CloseReason];
    /** The server rejected an action (for example, a guest tried to change the state). */
    error: [error: TgbError];
};
/** Who to send to: everyone, the host, the game server, one player or several. */
export type Recipient = "all" | "host" | "server" | string | string[];
interface RoomSnapshot {
    code: string;
    mode: "server" | "p2p";
    host: string | null;
    players: RoomPlayer[];
    state: Json;
    version: number;
    settings: RoomSettings;
}
export declare class Room extends Emitter<RoomEvents> {
    readonly code: string;
    /** My id in the room. */
    readonly me: string;
    private readonly http;
    private readonly playerToken;
    private snapshot;
    private status;
    private socket;
    private reconnectDelay;
    private reconnectTimer;
    /**
     * What to send when the connection is back. Only `send` and `leave`: state
     * changes, host transfers and kicks are not queued. After a reconnect the host
     * sees the fresh state and decides again.
     */
    private queue;
    private heartbeat;
    private failedReconnects;
    private onVisibility;
    private firstWelcome;
    /** @internal Rooms are created by `TGB.createRoom` and `TGB.joinRoom`. */
    constructor(http: Http, playerToken: string, me: string, snapshot: RoomSnapshot);
    get state(): Json;
    get players(): RoomPlayer[];
    /** State version: grows by 1 with every change the server accepts. */
    get version(): number;
    get host(): string | null;
    get isHost(): boolean;
    get settings(): RoomSettings;
    get connection(): ConnectionStatus;
    /** Replace the whole state. Host only. */
    setState(state: Json): void;
    /**
     * Change a part of the state: `updateState({ round: 2 })`. Nested objects
     * are merged, `null` deletes a field. Host only.
     */
    updateState(patch: Json): void;
    /** Send data. By default, to everyone except yourself. */
    send(data: Json, to?: Recipient): void;
    sendToHost(data: Json): void;
    /** Hand over the host role. Host only. */
    transferHost(playerId: string): void;
    /** Remove a player for good. Host only. */
    kick(playerId: string): void;
    /** Leave the room for good. Without a connection, leaves over HTTP. */
    leave(): Promise<void>;
    /** Disconnect without leaving the room (come back with `joinRoom`). */
    close(): void;
    /** @internal Connect and wait for the first `welcome`. */
    open(): Promise<void>;
    private connect;
    /**
     * Reconnecting failed several times in a row. If the server says that the
     * room is gone or we were kicked, stop trying. If there is no network,
     * keep trying.
     */
    private checkStillAllowed;
    private scheduleReconnect;
    /** Back on the tab: connect at once, without waiting for the timer. */
    private watchVisibility;
    private isOnline;
    private push;
    private receive;
    private onWelcome;
    private onState;
    private onStatePatch;
    private onBye;
    private finish;
    private setStatus;
}
export type { RoomSnapshot };
