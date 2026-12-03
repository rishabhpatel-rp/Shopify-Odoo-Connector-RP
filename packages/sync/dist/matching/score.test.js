import { describe, expect, it } from "vitest";
import { scoreMatch, rankCandidates } from "./score.js";
describe("Wave E3 product matching", () => {
    it("exact SKU=1.0", () => expect(scoreMatch({ sku: "ABC" }, { sku: "abc" }).score).toBe(1.0));
    it("barcode=0.98", () => expect(scoreMatch({ barcode: "123" }, { barcode: "123" }).score).toBe(0.98));
    it("title token similarity", () => { const s = scoreMatch({ title: "Cotton Mug Blue" }, { title: "Blue Cotton Mug" }); expect(s.method).toBe("title"); expect(s.score).toBe(1); });
    it("rank + autoLink threshold", () => {
        const r = rankCandidates({ sku: "X", title: "Mug" }, [{ title: "Spoon" }, { sku: "X", title: "Mug" }], 0.85);
        expect(r[0].score).toBe(1);
        expect(r[0].autoLink).toBe(true);
        expect(r[0].method).toBe("sku");
    });
});
//# sourceMappingURL=score.test.js.map