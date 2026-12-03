import { describe, expect, it } from "vitest";
import { objectsToCsv, toCsv } from "./csv.js";
describe("toCsv", () => {
    it("emits header + rows with CRLF and trailing CRLF", () => {
        const csv = toCsv([{ a: 1, b: "x" }], [
            { header: "a", value: (r) => r.a },
            { header: "b", value: (r) => r.b },
        ]);
        expect(csv).toBe("a,b\r\n1,x\r\n");
    });
    it("quotes cells containing comma, quote, CR, LF; doubles embedded quotes", () => {
        const csv = objectsToCsv([{ note: 'he said "hi", then\nleft\r\n' }], ["note"]);
        expect(csv).toBe('note\r\n"he said ""hi"", then\nleft\r\n"\r\n');
    });
    it("renders null/undefined as empty; Date as ISO; booleans/numbers", () => {
        const d = new Date("2026-12-03T00:00:00.000Z");
        const csv = objectsToCsv([{ a: null, b: undefined, c: d, d: true, e: 0 }]);
        expect(csv).toBe("a,b,c,d,e\r\n,,2026-12-03T00:00:00.000Z,true,0\r\n");
    });
    it("defuses spreadsheet formula injection for string cells", () => {
        const csv = objectsToCsv([{ x: "=1+1" }, { x: "+cmd" }, { x: "-2" }, { x: "@SUM(1)" }, { x: "\tx" }], ["x"]);
        const lines = csv.split("\r\n");
        expect(lines[1]).toBe("'=1+1");
        expect(lines[2]).toBe("'+cmd");
        expect(lines[3]).toBe("'-2");
        expect(lines[4]).toBe("'@SUM(1)");
        expect(lines[5]).toBe("'\tx");
    });
    it("does not defuse plain numbers that merely look negative as strings vs numbers", () => {
        // numeric -2 (not a string) is safe; string "-2" is defused
        const csv = objectsToCsv([{ x: -2 }], ["x"]);
        expect(csv).toBe("x\r\n-2\r\n");
    });
});
//# sourceMappingURL=csv.test.js.map