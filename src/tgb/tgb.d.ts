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
    /** Публичный ключ игры (`tgb_pk_...`). */
    key: string;
    /** Адрес TGB. По умолчанию https://tgb.kovalev.app. */
    url?: string;
    /** Где помнить игрока между запусками. По умолчанию localStorage, в Node — память. */
    storage?: KeyValueStorage;
}
/** Хранилище ключ-значение, как localStorage. */
export interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export interface GameInfo {
    id: string;
    name: string;
    /** Есть ли у игры комнаты и в каком режиме. SDK учитывает это сам. */
    roomMode: "server" | "p2p" | null;
}
export interface PlayerInfo {
    id: string;
    name: string;
}
export interface CreateRoomOptions {
    /** Сколько игроков пускать. */
    maxPlayers?: number;
    /** Через сколько секунд хост переходит к другому, если пропал. По умолчанию 60. */
    hostTimeoutSeconds?: number;
    /** Начальное состояние. */
    state?: unknown;
}
export declare class TGB {
    readonly game: GameInfo;
    /** Хранилище данных игры (коллекции из `features.storage`). */
    readonly storage: GameStorage;
    /** Таблицы рекордов (из `features.leaderboards`). */
    readonly leaderboards: Leaderboards;
    private readonly http;
    private readonly local;
    private me;
    private constructor();
    /** Подключиться к TGB: проверить ключ и прочитать настройки игры. */
    static connect(options: ConnectOptions): Promise<TGB>;
    /** Текущий игрок, если он уже есть (например, с прошлого раза). */
    get currentPlayer(): PlayerInfo | null;
    /**
     * Анонимный игрок. Если в этом браузере игрок уже есть и сервер его помнит,
     * возвращается он (с прежним именем), иначе создаётся новый с именем `name`.
     */
    player(name: string): Promise<PlayerInfo>;
    /** Создать нового игрока, даже если в браузере уже есть другой. */
    newPlayer(name: string): Promise<PlayerInfo>;
    /** Создать комнату. Я в ней хост. */
    createRoom(options?: CreateRoomOptions): Promise<Room>;
    /** Войти в комнату по коду (или вернуться в неё после перезагрузки страницы). */
    joinRoom(code: string): Promise<Room>;
    /** Код комнаты, в которой игрок был в последний раз (чтобы вернуться после перезагрузки). */
    lastRoomCode(): string | null;
    /** Забыть последнюю комнату (например, игрок сам из неё вышел). */
    forgetLastRoom(): void;
    private enter;
    /** Проверить до запроса, чтобы не занять место в комнате зря. */
    private requireSupportedRooms;
    private requirePlayer;
    /** Ключ в хранилище: адрес сервера + игра. Игрок одного сервера не уйдёт на другой. */
    private storageKey;
}
