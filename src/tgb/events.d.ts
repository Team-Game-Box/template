type Handler<Args extends unknown[]> = (...args: Args) => void;
export declare class Emitter<Events extends Record<string, unknown[]>> {
    private handlers;
    /** Подписаться. Возвращает функцию, которая отписывает. */
    on<E extends keyof Events>(event: E, handler: Handler<Events[E]>): () => void;
    protected emit<E extends keyof Events>(event: E, ...args: Events[E]): void;
}
export {};
