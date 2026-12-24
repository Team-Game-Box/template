import type { Http } from "./http.ts";
export interface LeaderboardEntry {
    /** Место в таблице, с 1. У равных результатов одно место. */
    rank: number;
    playerId: string;
    playerName: string;
    score: number;
    /** Когда поставлен результат, секунды Unix. */
    achievedAt: number;
}
export interface SubmitResult {
    /** Лучший результат игрока после отправки. */
    best: LeaderboardEntry;
    /** Этот результат стал лучшим. */
    improved: boolean;
}
export interface TopOptions {
    /** Сколько записей, 1–100. По умолчанию 10. */
    limit?: number;
    /** Сколько пропустить (для страниц). */
    skip?: number;
}
export declare class Leaderboards {
    private readonly http;
    private readonly playerToken;
    /** `playerToken` — токен текущего игрока (бросает ошибку, если игрока нет). */
    constructor(http: Http, playerToken: () => string);
    /** Таблица по id из `features.leaderboards`. */
    board(id: string): Leaderboard;
}
export declare class Leaderboard {
    readonly id: string;
    private readonly http;
    private readonly playerToken;
    constructor(http: Http, id: string, playerToken: () => string);
    /** Отправить результат текущего игрока. Сохраняется, только если он лучше прежнего. */
    submit(score: number): Promise<SubmitResult>;
    /** Лучшие результаты. */
    top(options?: TopOptions): Promise<LeaderboardEntry[]>;
    /** Результат и место текущего игрока, `null` — результатов ещё нет. */
    me(): Promise<LeaderboardEntry | null>;
    /** Результат и место любого игрока по id. */
    player(playerId: string): Promise<LeaderboardEntry | null>;
    private path;
}
