import type { EntitySyncHandler, HandlerContext, HandlerResult, SyncEntityType } from "./handlers/types.js";

/** Dispatches entity sync jobs to Phase 4/5 handlers (`{ entityType, handle(ctx) }`). */
export class EntityHandlerRegistry {
  private readonly registry = new Map<SyncEntityType, EntitySyncHandler>();

  constructor(handlers: Iterable<EntitySyncHandler> = []) {
    for (const h of handlers) {
      this.registry.set(h.entityType, h);
    }
  }

  register(handler: EntitySyncHandler): void {
    this.registry.set(handler.entityType, handler);
  }

  getHandler(entityType: SyncEntityType): EntitySyncHandler | undefined {
    return this.registry.get(entityType);
  }

  async run<TPayload>(
    entityType: SyncEntityType,
    ctx: HandlerContext,
    payload: TPayload,
  ): Promise<HandlerResult> {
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