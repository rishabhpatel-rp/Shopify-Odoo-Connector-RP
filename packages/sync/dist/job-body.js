/** `shopId:entityType:entityId` per-record serialization (plan §9 / Wave A). */
export function syncSerializationKey(shopId, entityType, entityId) {
    return `${shopId}:${entityType}:${entityId}`;
}
//# sourceMappingURL=job-body.js.map