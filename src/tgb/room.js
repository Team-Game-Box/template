// A room: connection, state, players, host, messages.
//
// The game does not have to think about WebSocket: the SDK connects, reconnects
// after the tab was in the background or the network was lost, applies state
// changes and reports events.
import { Emitter } from "./events.js";
import { TgbError } from "./http.js";
import { applyMergePatch } from "./merge-patch.js";
const RECONNECT_FIRST_MS = 500;
const RECONNECT_MAX_MS = 10_000;
const MAX_QUEUED_MESSAGES = 200;
/** A message that waited for the connection longer than this is outdated and is not sent. */
const QUEUED_MESSAGE_TTL_MS = 10_000;
/** While the page is alive, ping this often: it shows the server that we are not frozen. */
const HEARTBEAT_MS = 15_000;
/** After this many failed reconnects in a row, ask the server whether we may still join. */
const FAILED_RECONNECTS_BEFORE_CHECK = 3;
export class Room extends Emitter {
    code;
    /** My id in the room. */
    me;
    http;
    playerToken;
    snapshot;
    status = "connecting";
    socket = null;
    reconnectDelay = RECONNECT_FIRST_MS;
    reconnectTimer = null;
    /**
     * What to send when the connection is back. Only `send` and `leave`: state
     * changes, host transfers and kicks are not queued. After a reconnect the host
     * sees the fresh state and decides again.
     */
    queue = [];
    heartbeat = null;
    failedReconnects = 0;
    onVisibility = null;
    firstWelcome = null;
    /** @internal Rooms are created by `TGB.createRoom` and `TGB.joinRoom`. */
    constructor(http, playerToken, me, snapshot) {
        super();
        this.http = http;
        this.playerToken = playerToken;
        this.code = snapshot.code;
        this.me = me;
        this.snapshot = snapshot;
    }
    // ---------- what is in the room now ----------
    get state() {
        return this.snapshot.state;
    }
    get players() {
        return this.snapshot.players;
    }
    /** State version: grows by 1 with every change the server accepts. */
    get version() {
        return this.snapshot.version;
    }
    get host() {
        return this.snapshot.host;
    }
    get isHost() {
        return this.snapshot.host === this.me;
    }
    get settings() {
        return this.snapshot.settings;
    }
    get connection() {
        return this.status;
    }
    // ---------- actions ----------
    /** Replace the whole state. Host only. */
    setState(state) {
        this.push({ type: "set_state", state });
    }
    /**
     * Change a part of the state: `updateState({ round: 2 })`. Nested objects
     * are merged, `null` deletes a field. Host only.
     */
    updateState(patch) {
        this.push({ type: "patch_state", patch });
    }
    /** Send data. By default, to everyone except yourself. */
    send(data, to = "all") {
        this.push({ type: "send", to, data });
    }
    sendToHost(data) {
        this.send(data, "host");
    }
    /** Hand over the host role. Host only. */
    transferHost(playerId) {
        this.push({ type: "transfer_host", to: playerId });
    }
    /** Remove a player for good. Host only. */
    kick(playerId) {
        this.push({ type: "kick", player: playerId });
    }
    /** Leave the room for good. Without a connection, leaves over HTTP. */
    async leave() {
        if (this.status === "closed")
            return;
        if (this.isOnline()) {
            this.push({ type: "leave" });
            return;
        }
        await this.http.request(`/v1/rooms/${encodeURIComponent(this.code)}/leave`, {
            method: "POST",
            playerToken: this.playerToken,
        });
        this.finish("left");
    }
    /** Disconnect without leaving the room (come back with `joinRoom`). */
    close() {
        this.finish("closed");
    }
    // ---------- connection ----------
    /** @internal Connect and wait for the first `welcome`. */
    open() {
        const ready = new Promise((resolve, reject) => {
            this.firstWelcome = { resolve, reject };
        });
        this.connect();
        this.watchVisibility();
        this.heartbeat = setInterval(() => {
            if (this.isOnline())
                this.socket.send(JSON.stringify({ type: "ping" }));
        }, HEARTBEAT_MS);
        return ready;
    }
    connect() {
        this.reconnectTimer = null;
        const socket = new WebSocket(this.http.liveUrl(this.code, this.playerToken));
        this.socket = socket;
        socket.onmessage = (event) => this.receive(String(event.data));
        socket.onclose = () => {
            if (this.socket !== socket)
                return;
            this.socket = null;
            if (this.status === "closed")
                return;
            if (this.firstWelcome) {
                // Never connected: tell the caller.
                this.firstWelcome.reject(new TgbError("connection_failed", "could not connect to the room"));
                this.firstWelcome = null;
                this.finish("closed");
                return;
            }
            this.setStatus("reconnecting");
            this.failedReconnects += 1;
            if (this.failedReconnects >= FAILED_RECONNECTS_BEFORE_CHECK)
                void this.checkStillAllowed();
            this.scheduleReconnect();
        };
    }
    /**
     * Reconnecting failed several times in a row. If the server says that the
     * room is gone or we were kicked, stop trying. If there is no network,
     * keep trying.
     */
    async checkStillAllowed() {
        try {
            await this.http.request(`/v1/rooms/${encodeURIComponent(this.code)}/join`, {
                method: "POST",
                playerToken: this.playerToken,
            });
        }
        catch (error) {
            if (!(error instanceof TgbError))
                return;
            if (error.code === "kicked")
                this.finish("kicked");
            else if (["room_not_found", "unknown_player", "unknown_key"].includes(error.code))
                this.finish("closed");
        }
    }
    scheduleReconnect() {
        if (this.reconnectTimer || this.status === "closed")
            return;
        this.reconnectTimer = setTimeout(() => this.connect(), this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_MS);
    }
    /** Back on the tab: connect at once, without waiting for the timer. */
    watchVisibility() {
        if (typeof document === "undefined")
            return;
        this.onVisibility = () => {
            if (document.visibilityState !== "visible" || this.status === "closed")
                return;
            if (this.socket) {
                // The socket may have died in the background: a ping checks it, and a dead one closes.
                if (this.isOnline())
                    this.socket.send(JSON.stringify({ type: "ping" }));
                return;
            }
            if (this.reconnectTimer)
                clearTimeout(this.reconnectTimer);
            this.reconnectDelay = RECONNECT_FIRST_MS;
            this.connect();
        };
        document.addEventListener("visibilitychange", this.onVisibility);
    }
    isOnline() {
        return this.socket?.readyState === WebSocket.OPEN && this.status === "online";
    }
    push(message) {
        const text = JSON.stringify(message);
        if (this.isOnline()) {
            this.socket.send(text);
            return;
        }
        const worthKeeping = message.type === "send" || message.type === "leave";
        if (!worthKeeping || this.status === "closed")
            return;
        if (this.queue.length >= MAX_QUEUED_MESSAGES) {
            this.emit("error", new TgbError("queue_full", "offline message queue is full, message dropped"));
            return;
        }
        this.queue.push({ text, at: Date.now() });
    }
    receive(text) {
        let message;
        try {
            message = JSON.parse(text);
        }
        catch {
            return;
        }
        switch (message.type) {
            case "welcome":
                return this.onWelcome(message.room);
            case "state":
                return this.onState(message.state, message.version);
            case "state_patch":
                return this.onStatePatch(message.patch, message.version);
            case "players":
                this.snapshot = { ...this.snapshot, players: message.players, host: message.host };
                return this.emit("players", message.players);
            case "host_changed":
                this.snapshot = { ...this.snapshot, host: message.host };
                return this.emit("host", message.host, message.reason);
            case "message":
                return this.emit("message", message.data, message.from);
            case "error":
                return this.emit("error", new TgbError(message.code, message.message));
            case "bye":
                return this.onBye(message.reason);
        }
    }
    onWelcome(room) {
        const hostChanged = room.host !== this.snapshot.host;
        this.snapshot = room;
        this.reconnectDelay = RECONNECT_FIRST_MS;
        this.failedReconnects = 0;
        this.setStatus("online");
        // The full state after a (re)connect: we may have missed something.
        this.emit("state", room.state);
        this.emit("players", room.players);
        if (hostChanged)
            this.emit("host", room.host, "host_timed_out");
        const freshSince = Date.now() - QUEUED_MESSAGE_TTL_MS;
        for (const { text, at } of this.queue.splice(0)) {
            if (at >= freshSince)
                this.socket?.send(text);
        }
        if (this.firstWelcome) {
            this.firstWelcome.resolve();
            this.firstWelcome = null;
        }
    }
    onState(state, version) {
        this.snapshot = { ...this.snapshot, state, version };
        this.emit("state", state);
    }
    onStatePatch(patch, version) {
        if (version !== this.snapshot.version + 1) {
            // We missed a change: reconnect and get the whole state.
            this.socket?.close();
            return;
        }
        const state = applyMergePatch(this.snapshot.state, patch);
        this.onState(state, version);
    }
    onBye(reason) {
        if (reason === "server_stopping")
            return; // the server is restarting: the socket will close and we will reconnect
        this.finish(reason);
    }
    finish(reason) {
        if (this.status === "closed")
            return;
        this.setStatus("closed");
        if (this.reconnectTimer)
            clearTimeout(this.reconnectTimer);
        if (this.heartbeat)
            clearInterval(this.heartbeat);
        if (this.onVisibility)
            document.removeEventListener("visibilitychange", this.onVisibility);
        this.queue = [];
        const socket = this.socket;
        this.socket = null;
        socket?.close();
        this.emit("closed", reason);
    }
    setStatus(status) {
        if (this.status === status)
            return;
        this.status = status;
        this.emit("connection", status);
    }
}
