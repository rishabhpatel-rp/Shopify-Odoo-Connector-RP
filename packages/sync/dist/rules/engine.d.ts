/** Wave E2: deterministic order/product rules engine. JSON conditions (and/or) + actions. */
export type RuleCondition = {
    field: string;
    op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "startsWith" | "in" | "regex";
    value: unknown;
} | {
    and: RuleCondition[];
} | {
    or: RuleCondition[];
} | {
    not: RuleCondition;
};
export type RuleAction = {
    type: "skip";
} | {
    type: "sync";
} | {
    type: "hold";
} | {
    type: "set_warehouse";
    warehouseId: number;
} | {
    type: "set_team";
    teamId: number;
} | {
    type: "set_salesperson";
    userId: number;
} | {
    type: "set_fiscal_position";
    fiscalPositionId: number;
} | {
    type: "set_journal";
    journalId: number;
} | {
    type: "add_tag";
    tag: string;
};
export interface RuleDefinition {
    name?: string;
    conditions: RuleCondition;
    actions: RuleAction[];
    enabled?: boolean;
    priority?: number;
}
export interface RuleEvaluation {
    matched: boolean;
    actions: RuleAction[];
}
/** Evaluate a rule against an entity (e.g. order). Deterministic; no AI at runtime. */
export declare function evaluateRule(rule: RuleDefinition, data: unknown): RuleEvaluation;
/** Apply all matching rules in priority order; returns merged actions. */
export declare function evaluateRules(rules: RuleDefinition[], data: unknown): RuleAction[];
//# sourceMappingURL=engine.d.ts.map