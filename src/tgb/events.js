// Маленький типизированный эмиттер событий: room.on("state", (state) => ...).
export class Emitter {
    handlers = {};
    /** Подписаться. Возвращает функцию, которая отписывает. */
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
                // Ошибка в обработчике игры не должна ломать SDK.
                console.error(`TGB: ошибка в обработчике события ${String(event)}`, error);
            }
        }
    }
}
