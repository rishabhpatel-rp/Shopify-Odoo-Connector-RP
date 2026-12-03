function getPath(obj, path) {
    return path.split(".").reduce((acc, k) => (acc && typeof acc === "object" ? acc[k] : undefined), obj);
}
function evalCondition(c, data) {
    if ("and" in c)
        return c.and.every((x) => evalCondition(x, data));
    if ("or" in c)
        return c.or.some((x) => evalCondition(x, data));
    if ("not" in c)
        return !evalCondition(c.not, data);
    const actual = getPath(data, c.field);
    const v = c.value;
    switch (c.op) {
        case "eq": return actual === v;
        case "neq": return actual !== v;
        case "gt": return typeof actual === "number" && typeof v === "number" && actual > v;
        case "gte": return typeof actual === "number" && typeof v === "number" && actual >= v;
        case "lt": return typeof actual === "number" && typeof v === "number" && actual < v;
        case "lte": return typeof actual === "number" && typeof v === "number" && actual <= v;
        case "contains": return typeof actual === "string" && typeof v === "string" && actual.includes(v);
        case "startsWith": return typeof actual === "string" && typeof v === "string" && actual.startsWith(v);
        case "in": return Array.isArray(v) && v.includes(actual);
        case "regex": {
            try {
                return typeof actual === "string" && new RegExp(String(v)).test(actual);
            }
            catch {
                return false;
            }
        }
        default: return false;
    }
}
/** Evaluate a rule against an entity (e.g. order). Deterministic; no AI at runtime. */
export function evaluateRule(rule, data) {
    if (rule.enabled === false)
        return { matched: false, actions: [] };
    const matched = evalCondition(rule.conditions, data);
    return { matched, actions: matched ? rule.actions : [] };
}
/** Apply all matching rules in priority order; returns merged actions. */
export function evaluateRules(rules, data) {
    const ordered = [...rules].filter((r) => r.enabled !== false).sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
    const out = [];
    for (const r of ordered) {
        const e = evaluateRule(r, data);
        if (e.matched)
            out.push(...e.actions);
    }
    // first 'skip' wins
    if (out.some((a) => a.type === "skip"))
        return [{ type: "skip" }];
    return out;
}
//# sourceMappingURL=engine.js.map