// SDK платформы TGB (Team Game Box).
//
//   import { TGB } from "https://tgb.kovalev.app/sdk/tgb.js";
//
//   const tgb = await TGB.connect({ key: "tgb_pk_..." });
//   await tgb.player("Аня");                 // анонимный игрок, запоминается в браузере
//   const room = await tgb.createRoom();     // или tgb.joinRoom("KQZT")
//   room.on("state", (state) => render(state));
//   room.on("message", (data, from) => ...);
//   if (room.isHost) room.setState({ round: 1 });
//
// SDK скрывает детали: где хранится состояние, как устроена связь,
// переподключение после сворачивания вкладки и смену хоста.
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
    /** Хранилище данных игры (коллекции из `features.storage`). */
    storage;
    /** Таблицы рекордов (из `features.leaderboards`). */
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
    /** Подключиться к TGB: проверить ключ и прочитать настройки игры. */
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
    /** Текущий игрок, если он уже есть (например, с прошлого раза). */
    get currentPlayer() {
        return this.me && { id: this.me.id, name: this.me.name };
    }
    /**
     * Анонимный игрок. Если в этом браузере игрок уже есть и сервер его помнит,
     * возвращается он (с прежним именем), иначе создаётся новый с именем `name`.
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
    /** Создать нового игрока, даже если в браузере уже есть другой. */
    async newPlayer(name) {
        const created = await this.http.request("/v1/players", {
            method: "POST",
            body: { name },
        });
        this.me = { ...created.player, token: created.token };
        writeJson(this.local, this.storageKey("player"), this.me);
        return created.player;
    }
    /** Создать комнату. Я в ней хост. */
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
    /** Войти в комнату по коду (или вернуться в неё после перезагрузки страницы). */
    async joinRoom(code) {
        this.requireSupportedRooms();
        const me = this.requirePlayer();
        const snapshot = await this.http.request(`/v1/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
            method: "POST",
            playerToken: me.token,
        });
        return this.enter(snapshot);
    }
    /** Код комнаты, в которой игрок был в последний раз (чтобы вернуться после перезагрузки). */
    lastRoomCode() {
        return this.local.getItem(this.storageKey("room"));
    }
    /** Забыть последнюю комнату (например, игрок сам из неё вышел). */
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
    /** Проверить до запроса, чтобы не занять место в комнате зря. */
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
    /** Ключ в хранилище: адрес сервера + игра. Игрок одного сервера не уйдёт на другой. */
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
        // localStorage бывает запрещён (приватный режим, iframe) — тогда память.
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
