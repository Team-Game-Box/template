// A small typed event emitter: room.on("state", (state) => ...).
export class Emitter {
    handlers = {};
    /** Subscribe. Returns a function that unsubscribes. */
    on(event, handler) {
        const set = (this.handlers[event] ??= new Set());
        set.add(handler);
        return () => set.delete(handler);
    }
    emit(event, ...args) {
        for (const handler of this.handlers[event] ?? []) {
            try {
                handler(...args);
            }
            catch (error) {
                // An error in the game's handler must not break the SDK.
                console.error(`TGB: error in a "${String(event)}" event handler`, error);
            }
        }
    }
}
