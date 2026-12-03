/** Wave E3: product matching score. exact SKU > barcode > normalized title. */
export interface MatchableProduct {
    sku?: string | null;
    barcode?: string | null;
    title?: string | null;
}
export type MatchMethod = "sku" | "barcode" | "title" | "attribute";
export interface MatchScore {
    score: number;
    method: MatchMethod;
}
export declare function scoreMatch(a: MatchableProduct, b: MatchableProduct): MatchScore;
/** Rank candidates; caller stores MatchCandidate + auto-links only if enabled + >= threshold. */
export declare function rankCandidates(target: MatchableProduct, candidates: MatchableProduct[], threshold?: number): Array<{
    candidate: MatchableProduct;
    score: number;
    method: MatchMethod;
    autoLink: boolean;
}>;
//# sourceMappingURL=score.d.ts.map