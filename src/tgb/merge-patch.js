// JSON Merge Patch (RFC 7396): как сервер TGB меняет часть состояния.
// - поле со значением null удаляет поле;
// - объекты сливаются рекурсивно;
// - всё остальное (числа, строки, массивы) заменяется целиком.
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/** Применить патч и вернуть новое значение. Исходное не меняется. */
export function applyMergePatch(target, patch) {
    if (!isObject(patch))
        return patch;
    const result = isObject(target) ? { ...target } : {};
    for (const [key, value] of Object.entries(patch)) {
        if (value === null)
            delete result[key];
        else
            result[key] = applyMergePatch(result[key] ?? null, value);
    }
    return result;
}
/**
 * Патч, который превращает `before` в `after`. Если ничего не изменилось — `undefined`.
 * Массивы сравниваются целиком: изменился элемент — уходит весь массив.
 * Поэтому то, что растёт, лучше хранить объектом с ключами, а не массивом.
 */
export function createMergePatch(before, after) {
    if (!isObject(before) || !isObject(after)) {
        return sameJson(before, after) ? undefined : after;
    }
    const patch = {};
    for (const key of Object.keys(before)) {
        if (!(key in after))
            patch[key] = null;
    }
    for (const [key, value] of Object.entries(after)) {
        if (!(key in before)) {
            patch[key] = value;
            continue;
        }
        const change = createMergePatch(before[key], value);
        if (change !== undefined)
            patch[key] = change;
    }
    return Object.keys(patch).length ? patch : undefined;
}
function sameJson(a, b) {
    if (a === b)
        return true;
    return JSON.stringify(a) === JSON.stringify(b);
}
