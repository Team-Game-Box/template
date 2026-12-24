export type Json = null | boolean | number | string | Json[] | {
    [key: string]: Json;
};
/** Apply a patch and return the new value. The original is not changed. */
export declare function applyMergePatch(target: Json, patch: Json): Json;
/**
 * The patch that turns `before` into `after`, or `undefined` if nothing changed.
 * Arrays are compared as a whole: if one item changed, the whole array is sent.
 * So keep growing data in an object with keys, not in an array.
 */
export declare function createMergePatch(before: Json, after: Json): Json | undefined;
