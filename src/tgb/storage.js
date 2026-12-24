// Game storage: JSON documents in collections.
//
//   const words = tgb.storage.collection<{ word: string; level: string }>("words");
//   await words.put("w1", { word: "cat", level: "easy" });
//   const easy = await words.find({ where: { level: "easy" }, limit: 10 });
//
// Collections are declared in the game settings (`features.storage`). One game's
// documents are not visible to other games.
import { TgbError } from "./http.js";
export class GameStorage {
    http;
    constructor(http) {
        this.http = http;
    }
    /** A collection by its name in `features.storage`. */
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
    /** The document with this key, or `null` if there is none. */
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
    /** Write the whole document: create or replace it. */
    async put(id, data) {
        const saved = await this.http.request(this.documentPath(id), { method: "PUT", body: data });
        return toDocument(saved);
    }
    /** Delete the document. `true` if it existed. */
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
    /** Find documents by their fields. */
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
