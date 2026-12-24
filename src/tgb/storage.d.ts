import type { Http } from "./http.ts";
import type { Json } from "./merge-patch.ts";
/** Документ из хранилища. */
export interface StoredDocument<T> {
    /** Ключ документа в коллекции. */
    id: string;
    data: T;
    /** Время последней записи, секунды Unix. */
    updatedAt: number;
}
/** Условие на поле: значение (равенство), `{ $gt: x }` — больше, `{ $lt: x }` — меньше. */
export type FieldCondition = string | number | boolean | null | {
    $gt: string | number;
} | {
    $lt: string | number;
};
export interface FindQuery {
    /** Поле (можно через точку: `player.name`) → условие. Все условия сразу (И). */
    where?: Record<string, FieldCondition>;
    /** Сортировка по полям, по умолчанию по возрастанию. */
    sort?: {
        field: string;
        order?: "asc" | "desc";
    }[];
    /** Сколько документов вернуть, 1–100. По умолчанию 20. */
    limit?: number;
    /** Сколько пропустить (для страниц). */
    skip?: number;
}
export declare class GameStorage {
    private readonly http;
    constructor(http: Http);
    /** Коллекция по имени из `features.storage`. */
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
    /** Документ по ключу или `null`, если его нет. */
    get(id: string): Promise<StoredDocument<T> | null>;
    /** Записать документ целиком: создать или заменить. */
    put(id: string, data: T): Promise<StoredDocument<T>>;
    /** Удалить документ. `true`, если он был. */
    delete(id: string): Promise<boolean>;
    /** Найти документы по полям. */
    find(query?: FindQuery): Promise<StoredDocument<T>[]>;
    private documentPath;
}
