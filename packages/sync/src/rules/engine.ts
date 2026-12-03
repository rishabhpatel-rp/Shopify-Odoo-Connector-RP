/** Wave E2: deterministic order/product rules engine. JSON conditions (and/or) + actions. */
export type RuleCondition =
  | { field: string; op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "startsWith" | "in" | "regex"; value: unknown }
  | { and: RuleCondition[] }
  | { or: RuleCondition[] }
  | { not: RuleCondition };

export type RuleAction =
  | { type: "skip" }
  | { type: "sync" }
  | { type: "hold" }
  | { type: "set_warehouse"; warehouseId: number }
  | { type: "set_team"; teamId: number }
  | { type: "set_salesperson"; userId: number }
  | { type: "set_fiscal_position"; fiscalPositionId: number }
  | { type: "set_journal"; journalId: number }
  | { type: "add_tag"; tag: string };

export interface RuleDefinition {
  name?: string;
  conditions: RuleCondition; // root and/or
  actions: RuleAction[];
  enabled?: boolean;
  priority?: number;
}

function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), obj);
}

function evalCondition(c: RuleCondition, data: unknown): boolean {
  if ("and" in c) return c.and.every((x) => evalCondition(x, data));
  if ("or" in c) return c.or.some((x) => evalCondition(x, data));
  if ("not" in c) return !evalCondition(c.not, data);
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
    case "regex": { try { return typeof actual === "string" && new RegExp(String(v)).test(actual); } catch { return false; } }
    default: return false;
  }
}

export interface RuleEvaluation { matched: boolean; actions: RuleAction[] }

/** Evaluate a rule against an entity (e.g. order). Deterministic; no AI at runtime. */
export function evaluateRule(rule: RuleDefinition, data: unknown): RuleEvaluation {
  if (rule.enabled === false) return { matched: false, actions: [] };
  const matched = evalCondition(rule.conditions, data);
  return { matched, actions: matched ? rule.actions : [] };
}

/** Apply all matching rules in priority order; returns merged actions. */
export function evaluateRules(rules: RuleDefinition[], data: unknown): RuleAction[] {
  const ordered = [...rules].filter((r) => r.enabled !== false).sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  const out: RuleAction[] = [];
  for (const r of ordered) { const e = evaluateRule(r, data); if (e.matched) out.push(...e.actions); }
  // first 'skip' wins
  if (out.some((a) => a.type === "skip")) return [{ type: "skip" }];
  return out;
}
