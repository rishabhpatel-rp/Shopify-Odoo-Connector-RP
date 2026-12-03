import type { EntitySyncHandler, HandlerContext, HandlerResult, SyncEntityType } from "./handlers/types.js";
/** Dispatches entity sync jobs to Phase 4/5 handlers (`{ entityType, handle(ctx) }`). */
export declare class EntityHandlerRegistry {
    private readonly registry;
    constructor(handlers?: Iterable<EntitySyncHandler>);
    register(handler: EntitySyncHandler): void;
    getHandler(entityType: SyncEntityType): EntitySyncHandler | undefined;
    run<TPayload>(entityType: SyncEntityType, ctx: HandlerContext, payload: TPayload): Promise<HandlerResult>;
}
//# sourceMappingURL=handler-registry.d.ts.map