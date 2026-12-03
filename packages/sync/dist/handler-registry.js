/** Dispatches entity sync jobs to Phase 4/5 handlers (`{ entityType, handle(ctx) }`). */
export class EntityHandlerRegistry {
    registry = new Map();
    constructor(handlers = []) {
        for (const h of handlers) {
            this.registry.set(h.entityType, h);
        }
    }
    register(handler) {
        this.registry.set(handler.entityType, handler);
    }
    getHandler(entityType) {
        return this.registry.get(entityType);
    }
    async run(entityType, ctx, payload) {
        const handler = this.registry.get(entityType);
        if (!handler) {
            return {
                ok: false,
                entityType,
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                errors: [`No handler registered for entityType=${entityType}`],
            };
        }
        return handler.handle(ctx, payload);
    }
}
//# sourceMappingURL=handler-registry.js.map