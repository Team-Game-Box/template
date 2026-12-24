/** Ошибка TGB. `code` стабилен (например, "room_full"), `message` — для людей. */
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
    /** Адрес WebSocket комнаты. Ключ и токен в адресе: браузер не даёт ставить заголовки WebSocket. */
    liveUrl(code: string, playerToken: string): string;
}
