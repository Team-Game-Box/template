import type { Http } from "./http.ts";
import type { Json } from "./merge-patch.ts";
/** A stored document. */
export interface StoredDocument<T> {
    /** The document's key in the collection. */
    id: string;
    data: T;
    /** When it was last written, Unix seconds. */
    updatedAt: number;
}
/** A condition on a field: a value (equals), `{ $gt: x }` (greater) or `{ $lt: x }` (less). */
export type FieldCondition = string | number | boolean | null | {
    $gt: string | number;
} | {
    $lt: string | number;
};
export interface FindQuery {
    /** Field (dots allowed: `player.name`) → condition. All conditions must match. */
    where?: Record<string, FieldCondition>;
    /** Sort by fields, ascending by default. */
    sort?: {
        field: string;
        order?: "asc" | "desc";
    }[];
    /** How many documents to return, 1–100. 20 by default. */
    limit?: number;
    /** How many to skip (for paging). */
    skip?: number;
}
export declare class GameStorage {
    private readonly http;
    constructor(http: Http);
    /** A collection by its name in `features.storage`. */
    collection<T extends {
        [field: string]: Json;
    } = {
        [field: string]: Json;
    }>(name: string): Collection<T>;
}
export declare class Collection<T> {
    readonly name: string;
    private readonly http;
    constructor(http: Http, name: string);
    /** The document with this key, or `null` if there is none. */
    get(id: string): Promise<StoredDocument<T> | null>;
    /** Write the whole document: create or replace it. */
    put(id: string, data: T): Promise<StoredDocument<T>>;
    /** Delete the document. `true` if it existed. */
    delete(id: string): Promise<boolean>;
    /** Find documents by their fields. */
    find(query?: FindQuery): Promise<StoredDocument<T>[]>;
    private documentPath;
}
