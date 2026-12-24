// Хранилище данных игры: JSON-документы в коллекциях.
//
//   const words = tgb.storage.collection<{ word: string; level: string }>("words");
//   await words.put("w1", { word: "кот", level: "easy" });
//   const easy = await words.find({ where: { level: "easy" }, limit: 10 });
//
// Коллекции объявляются в настройках игры (`features.storage`). Документы
// одной игры не видны другим играм.
import { TgbError } from "./http.js";
export class GameStorage {
    http;
    constructor(http) {
        this.http = http;
    }
    /** Коллекция по имени из `features.storage`. */
    collection(name) {
        return new Collection(this.http, name);
    }
}
export class Collection {
    name;
    http;
    constructor(http, name) {
        this.http = http;
        this.name = name;
    }
    /** Документ по ключу или `null`, если его нет. */
    async get(id) {
        try {
            return toDocument(await this.http.request(this.documentPath(id)));
        }
        catch (error) {
            if (error instanceof TgbError && error.code === "not_found")
                return null;
            throw error;
        }
    }
    /** Записать документ целиком: создать или заменить. */
    async put(id, data) {
        const saved = await this.http.request(this.documentPath(id), { method: "PUT", body: data });
        return toDocument(saved);
    }
    /** Удалить документ. `true`, если он был. */
    async delete(id) {
        try {
            await this.http.request(this.documentPath(id), { method: "DELETE" });
            return true;
        }
        catch (error) {
            if (error instanceof TgbError && error.code === "not_found")
                return false;
            throw error;
        }
    }
    /** Найти документы по полям. */
    async find(query = {}) {
        const answer = await this.http.request(`/v1/storage/${encodeURIComponent(this.name)}/find`, { method: "POST", body: query });
        return answer.documents.map((document) => toDocument(document));
    }
    documentPath(id) {
        return `/v1/storage/${encodeURIComponent(this.name)}/docs/${encodeURIComponent(id)}`;
    }
}
function toDocument(answer) {
    return { id: answer.id, data: answer.data, updatedAt: answer.updated_at };
}
