import { toCsv } from "./csv.js";
const SYNC_JOB_COLUMNS = [
    { header: "id", value: (r) => r.id },
    { header: "shopId", value: (r) => r.shopId },
    { header: "entityType", value: (r) => r.entityType },
    { header: "entityId", value: (r) => r.entityId },
    { header: "direction", value: (r) => r.direction },
    { header: "status", value: (r) => r.status },
    { header: "attempts", value: (r) => r.attempts },
    { header: "source", value: (r) => r.source },
    { header: "error", value: (r) => r.error ?? r.lastError ?? null },
    { header: "startedAt", value: (r) => iso(r.startedAt) },
    { header: "finishedAt", value: (r) => iso(r.finishedAt) },
    { header: "createdAt", value: (r) => iso(r.createdAt) },
];
const SYNC_LOG_COLUMNS = [
    { header: "id", value: (r) => r.id },
    { header: "shopId", value: (r) => r.shopId },
    { header: "jobId", value: (r) => r.jobId ?? null },
    { header: "level", value: (r) => r.level },
    { header: "entity", value: (r) => r.entity ?? null },
    { header: "entityId", value: (r) => r.entityId ?? null },
    { header: "code", value: (r) => r.code ?? null },
    { header: "message", value: (r) => r.message },
    { header: "createdAt", value: (r) => iso(r.createdAt) },
];
const ENTITY_LINK_COLUMNS = [
    { header: "id", value: (r) => r.id },
    { header: "shopId", value: (r) => r.shopId },
    { header: "entityType", value: (r) => r.entityType },
    { header: "shopifyId", value: (r) => r.shopifyId },
    { header: "odooModel", value: (r) => r.odooModel },
    { header: "odooId", value: (r) => r.odooId },
    { header: "status", value: (r) => r.status },
    { header: "lastWrittenBy", value: (r) => r.lastWrittenBy ?? null },
    { header: "lastSyncedAt", value: (r) => iso(r.lastSyncedAt) },
];
const CONFLICT_COLUMNS = [
    { header: "id", value: (r) => r.id },
    { header: "shopId", value: (r) => r.shopId },
    { header: "entity", value: (r) => r.entity },
    { header: "field", value: (r) => r.field },
    { header: "resolution", value: (r) => r.resolution ?? null },
    { header: "resolvedAt", value: (r) => iso(r.resolvedAt) },
    { header: "createdAt", value: (r) => iso(r.createdAt) },
];
const IMPORT_RUN_COLUMNS = [
    { header: "id", value: (r) => r.id },
    { header: "shopId", value: (r) => r.shopId },
    { header: "entity", value: (r) => r.entity },
    { header: "status", value: (r) => r.status },
    { header: "cursor", value: (r) => r.cursor ?? null },
    { header: "createdAt", value: (r) => iso(r.createdAt) },
    { header: "updatedAt", value: (r) => iso(r.updatedAt) },
];
function iso(v) {
    if (v === null || v === undefined)
        return null;
    return v instanceof Date ? v.toISOString() : String(v);
}
export function syncJobsToCsv(rows) {
    return toCsv(rows, SYNC_JOB_COLUMNS);
}
export function syncLogsToCsv(rows) {
    return toCsv(rows, SYNC_LOG_COLUMNS);
}
export function entityLinksToCsv(rows) {
    return toCsv(rows, ENTITY_LINK_COLUMNS);
}
export function conflictsToCsv(rows) {
    return toCsv(rows, CONFLICT_COLUMNS);
}
export function importRunsToCsv(rows) {
    return toCsv(rows, IMPORT_RUN_COLUMNS);
}
/** Simple counts by key; row counts are reported separately so reports can be checked against DB. */
export function countBy(rows, key) {
    const out = {};
    for (const r of rows) {
        const k = key(r);
        out[k] = (out[k] ?? 0) + 1;
    }
    return out;
}
export function summarize(rows) {
    return { total: rows.length, byStatus: countBy(rows, (r) => r.status) };
}
/** CSV content type + filename header value for HTTP responses. */
export function csvResponseHeaders(filename) {
    return {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
    };
}
//# sourceMappingURL=reports.js.map