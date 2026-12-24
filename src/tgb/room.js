// Комната: связь с сервером, состояние, игроки, хост, сообщения.
//
// Игре не нужно думать о WebSocket: SDK сам подключается, переподключается
// после сворачивания вкладки или потери сети, применяет изменения состояния
// и сообщает о событиях.
import { Emitter } from "./events.js";
import { TgbError } from "./http.js";
import { applyMergePatch } from "./merge-patch.js";
const RECONNECT_FIRST_MS = 500;
const RECONNECT_MAX_MS = 10_000;
const MAX_QUEUED_MESSAGES = 200;
/** Сообщение, которое ждало связи дольше, уже неактуально: не отправляем. */
const QUEUED_MESSAGE_TTL_MS = 10_000;
/** Пока страница жива, раз в столько шлём ping: сервер так видит, что мы не замёрзли. */
const HEARTBEAT_MS = 15_000;
/** После стольких неудачных переподключений подряд спрашиваем сервер, пустят ли нас вообще. */
const FAILED_RECONNECTS_BEFORE_CHECK = 3;
export class Room extends Emitter {
    code;
    /** Мой id в комнате. */
    me;
    http;
    playerToken;
    snapshot;
    status = "connecting";
    socket = null;
    reconnectDelay = RECONNECT_FIRST_MS;
    reconnectTimer = null;
    /**
     * Что отправить, когда связь вернётся. Только `send` и `leave`: состояние,
     * смену хоста и выгон без связи не копим — после переподключения хост
     * видит свежую картину и решает заново.
     */
    queue = [];
    heartbeat = null;
    failedReconnects = 0;
    onVisibility = null;
    firstWelcome = null;
    /** @internal Комнату создаёт `TGB.createRoom` или `TGB.joinRoom`. */
    constructor(http, playerToken, me, snapshot) {
        super();
        this.http = http;
        this.playerToken = playerToken;
        this.code = snapshot.code;
        this.me = me;
        this.snapshot = snapshot;
    }
    // ---------- что сейчас в комнате ----------
    get state() {
        return this.snapshot.state;
    }
    get players() {
        return this.snapshot.players;
    }
    /** Версия состояния: растёт на 1 с каждым изменением, которое принял сервер. */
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
    // ---------- действия ----------
    /** Заменить состояние целиком. Только хост. */
    setState(state) {
        this.push({ type: "set_state", state });
    }
    /**
     * Изменить часть состояния: `updateState({ round: 2 })`. Вложенные объекты
     * сливаются, `null` удаляет поле. Только хост.
     */
    updateState(patch) {
        this.push({ type: "patch_state", patch });
    }
    /** Отправить данные. По умолчанию всем, кроме себя. */
    send(data, to = "all") {
        this.push({ type: "send", to, data });
    }
    sendToHost(data) {
        this.send(data, "host");
    }
    /** Передать роль хоста. Только хост. */
    transferHost(playerId) {
        this.push({ type: "transfer_host", to: playerId });
    }
    /** Выгнать игрока насовсем. Только хост. */
    kick(playerId) {
        this.push({ type: "kick", player: playerId });
    }
    /** Выйти из комнаты насовсем. Работает и без связи: тогда выходим через HTTP. */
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
    /** Отключиться, не выходя из комнаты (вернуться можно через `joinRoom`). */
    close() {
        this.finish("closed");
    }
    // ---------- связь ----------
    /** @internal Подключиться и дождаться первого `welcome`. */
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
                // Не удалось подключиться ни разу: сообщаем вызывающему.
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
     * Переподключиться не выходит несколько раз подряд. Если сервер отвечает,
     * что комнаты нет или нас выгнали, — больше не пытаемся. Если сети нет,
     * продолжаем пробовать.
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
    /** Вернулись на вкладку: не ждём таймера, подключаемся сразу. */
    watchVisibility() {
        if (typeof document === "undefined")
            return;
        this.onVisibility = () => {
            if (document.visibilityState !== "visible" || this.status === "closed")
                return;
            if (this.socket) {
                // Сокет есть, но мог «умереть» во сне: ping проверит, и если связи нет, он закроется.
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
        // Полное состояние после (пере)подключения: могли что-то пропустить.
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
            // Пропустили изменение: переподключаемся и получаем состояние целиком.
            this.socket?.close();
            return;
        }
        const state = applyMergePatch(this.snapshot.state, patch);
        this.onState(state, version);
    }
    onBye(reason) {
        if (reason === "server_stopping")
            return; // сервер перезапускается, сокет закроется и мы переподключимся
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
