// Запросы к HTTP API TGB и ошибки.
/** Ошибка TGB. `code` стабилен (например, "room_full"), `message` — для людей. */
export class TgbError extends Error {
    code;
    status;
    constructor(code, message, status = 0) {
        super(message);
        this.name = "TgbError";
        this.code = code;
        this.status = status;
    }
}
export class Http {
    baseUrl;
    key;
    constructor(baseUrl, key) {
        this.baseUrl = baseUrl.replace(/\/+$/, "");
        this.key = key;
    }
    async request(path, options = {}) {
        const headers = { authorization: `Bearer ${this.key}` };
        if (options.body !== undefined)
            headers["content-type"] = "application/json";
        if (options.playerToken)
            headers["x-player-token"] = options.playerToken;
        let response;
        try {
            response = await fetch(this.baseUrl + path, {
                method: options.method ?? "GET",
                headers,
                body: options.body === undefined ? undefined : JSON.stringify(options.body),
            });
        }
        catch {
            throw new TgbError("network", "cannot reach the TGB server");
        }
        if (response.status === 204)
            return undefined;
        const body = await response.json().catch(() => null);
        if (!response.ok) {
            throw new TgbError(body?.error ?? "http_error", body?.message ?? `HTTP error ${response.status}`, response.status);
        }
        return body;
    }
    /** Адрес WebSocket комнаты. Ключ и токен в адресе: браузер не даёт ставить заголовки WebSocket. */
    liveUrl(code, playerToken) {
        const base = this.baseUrl.replace(/^http/, "ws");
        const query = new URLSearchParams({ key: this.key, player: playerToken });
        return `${base}/v1/rooms/${encodeURIComponent(code)}/live?${query}`;
    }
}
