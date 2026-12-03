/** Wave E3: product matching score. exact SKU > barcode > normalized title. */
export interface MatchableProduct { sku?: string | null; barcode?: string | null; title?: string | null }
export type MatchMethod = "sku" | "barcode" | "title" | "attribute";
export interface MatchScore { score: number; method: MatchMethod }

function norm(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function tokens(s: string): Set<string> { return new Set(norm(s).split(" ").filter(Boolean)); }
function tokenSimilarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b); if (A.size === 0 || B.size === 0) return 0;
  let inter = 0; for (const t of A) if (B.has(t)) inter++;
  return inter / Math.max(A.size, B.size);
}

export function scoreMatch(a: MatchableProduct, b: MatchableProduct): MatchScore {
  if (a.sku && b.sku && norm(a.sku) === norm(b.sku) && norm(a.sku) !== "") return { score: 1.0, method: "sku" };
  if (a.barcode && b.barcode && norm(a.barcode) === norm(b.barcode) && norm(a.barcode) !== "") return { score: 0.98, method: "barcode" };
  const sim = tokenSimilarity(a.title ?? "", b.title ?? "");
  return { score: Math.round(sim * 100) / 100, method: "title" };
}

/** Rank candidates; caller stores MatchCandidate + auto-links only if enabled + >= threshold. */
export function rankCandidates(target: MatchableProduct, candidates: MatchableProduct[], threshold = 0.85): Array<{ candidate: MatchableProduct; score: number; method: MatchMethod; autoLink: boolean }> {
  return candidates.map((c) => { const s = scoreMatch(target, c); return { candidate: c, score: s.score, method: s.method, autoLink: s.score >= threshold }; }).sort((a, b) => b.score - a.score);
}
