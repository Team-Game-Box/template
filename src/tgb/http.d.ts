/** A TGB error. `code` is stable (for example, "room_full"), `message` is for people. */
export declare class TgbError extends Error {
    readonly code: string;
    readonly status: number;
    constructor(code: string, message: string, status?: number);
}
export interface RequestOptions {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    playerToken?: string;
}
export declare class Http {
    readonly baseUrl: string;
    private readonly key;
    constructor(baseUrl: string, key: string);
    request<T>(path: string, options?: RequestOptions): Promise<T>;
    /** The room's WebSocket URL. The key and token are in the URL: browsers cannot set WebSocket headers. */
    liveUrl(code: string, playerToken: string): string;
}
