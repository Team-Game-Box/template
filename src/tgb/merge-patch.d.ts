export type Json = null | boolean | number | string | Json[] | {
    [key: string]: Json;
};
/** Применить патч и вернуть новое значение. Исходное не меняется. */
export declare function applyMergePatch(target: Json, patch: Json): Json;
/**
 * Патч, который превращает `before` в `after`. Если ничего не изменилось — `undefined`.
 * Массивы сравниваются целиком: изменился элемент — уходит весь массив.
 * Поэтому то, что растёт, лучше хранить объектом с ключами, а не массивом.
 */
export declare function createMergePatch(before: Json, after: Json): Json | undefined;
