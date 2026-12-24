import type { Http } from "./http.ts";
export interface LeaderboardEntry {
    /** Place on the board, from 1. Equal scores share a place. */
    rank: number;
    playerId: string;
    playerName: string;
    score: number;
    /** When the score was set, Unix seconds. */
    achievedAt: number;
}
export interface SubmitResult {
    /** The player's best score after this submission. */
    best: LeaderboardEntry;
    /** Whether this score became the best one. */
    improved: boolean;
}
export interface TopOptions {
    /** How many entries, 1–100. 10 by default. */
    limit?: number;
    /** How many to skip (for paging). */
    skip?: number;
}
export declare class Leaderboards {
    private readonly http;
    private readonly playerToken;
    /** `playerToken` returns the current player's token (throws if there is no player). */
    constructor(http: Http, playerToken: () => string);
    /** A board by its id in `features.leaderboards`. */
    board(id: string): Leaderboard;
}
export declare class Leaderboard {
    readonly id: string;
    private readonly http;
    private readonly playerToken;
    constructor(http: Http, id: string, playerToken: () => string);
    /** Submit the current player's score. It is saved only if it beats the previous best. */
    submit(score: number): Promise<SubmitResult>;
    /** The best scores. */
    top(options?: TopOptions): Promise<LeaderboardEntry[]>;
    /** The current player's score and rank, or `null` if there is no score yet. */
    me(): Promise<LeaderboardEntry | null>;
    /** Any player's score and rank, by player id. */
    player(playerId: string): Promise<LeaderboardEntry | null>;
    private path;
}
