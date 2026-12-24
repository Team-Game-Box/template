import { Emitter } from "./events.ts";
import type { Http } from "./http.ts";
import { TgbError } from "./http.ts";
import { type Json } from "./merge-patch.ts";
export interface RoomPlayer {
    id: string;
    name: string;
    /** На связи ли игрок сейчас (свернул вкладку — false, но из комнаты не ушёл). */
    online: boolean;
}
export type HostChangeReason = "transferred" | "host_timed_out" | "host_left";
/** Состояние связи с сервером. */
export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "closed";
/** Почему комната закрылась насовсем. */
export type CloseReason = "left" | "kicked" | "replaced_by_new_connection" | "closed";
export interface RoomSettings {
    max_players: number;
    host_timeout_seconds: number;
}
export type RoomEvents = {
    /** Состояние комнаты изменилось. Всегда приходит целиком, патчи SDK применяет сам. */
    state: [state: Json];
    /** Список игроков изменился: кто-то вошёл, вышел, пропал или вернулся. */
    players: [players: RoomPlayer[]];
    /** Сменился хост. */
    host: [hostId: string | null, reason: HostChangeReason];
    /** Сообщение от игрока (`from` — его id) или от сервера игры (`from` — "server"). */
    message: [data: Json, from: string];
    connection: [status: ConnectionStatus];
    /** Комната закрылась насовсем: вышли, выгнали или открыли в другой вкладке. */
    closed: [reason: CloseReason];
    /** Сервер отклонил действие (например, гость пытался менять состояние). */
    error: [error: TgbError];
};
/** Кому отправить: всем, хосту, серверу игры, одному игроку или нескольким. */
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
    /** Мой id в комнате. */
    readonly me: string;
    private readonly http;
    private readonly playerToken;
    private snapshot;
    private status;
    private socket;
    private reconnectDelay;
    private reconnectTimer;
    /**
     * Что отправить, когда связь вернётся. Только `send` и `leave`: состояние,
     * смену хоста и выгон без связи не копим — после переподключения хост
     * видит свежую картину и решает заново.
     */
    private queue;
    private heartbeat;
    private failedReconnects;
    private onVisibility;
    private firstWelcome;
    /** @internal Комнату создаёт `TGB.createRoom` или `TGB.joinRoom`. */
    constructor(http: Http, playerToken: string, me: string, snapshot: RoomSnapshot);
    get state(): Json;
    get players(): RoomPlayer[];
    /** Версия состояния: растёт на 1 с каждым изменением, которое принял сервер. */
    get version(): number;
    get host(): string | null;
    get isHost(): boolean;
    get settings(): RoomSettings;
    get connection(): ConnectionStatus;
    /** Заменить состояние целиком. Только хост. */
    setState(state: Json): void;
    /**
     * Изменить часть состояния: `updateState({ round: 2 })`. Вложенные объекты
     * сливаются, `null` удаляет поле. Только хост.
     */
    updateState(patch: Json): void;
    /** Отправить данные. По умолчанию всем, кроме себя. */
    send(data: Json, to?: Recipient): void;
    sendToHost(data: Json): void;
    /** Передать роль хоста. Только хост. */
    transferHost(playerId: string): void;
    /** Выгнать игрока насовсем. Только хост. */
    kick(playerId: string): void;
    /** Выйти из комнаты насовсем. Работает и без связи: тогда выходим через HTTP. */
    leave(): Promise<void>;
    /** Отключиться, не выходя из комнаты (вернуться можно через `joinRoom`). */
    close(): void;
    /** @internal Подключиться и дождаться первого `welcome`. */
    open(): Promise<void>;
    private connect;
    /**
     * Переподключиться не выходит несколько раз подряд. Если сервер отвечает,
     * что комнаты нет или нас выгнали, — больше не пытаемся. Если сети нет,
     * продолжаем пробовать.
     */
    private checkStillAllowed;
    private scheduleReconnect;
    /** Вернулись на вкладку: не ждём таймера, подключаемся сразу. */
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
