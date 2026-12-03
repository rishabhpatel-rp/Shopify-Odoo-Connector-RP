import { describe, expect, it } from "vitest";
import { buildMethodCall, encodeValue, parseXmlRpcResponse } from "./xmlrpc-codec.js";
describe("encodeValue", () => {
    it("encodes scalars", () => {
        expect(encodeValue(true)).toBe("<value><boolean>1</boolean></value>");
        expect(encodeValue(false)).toBe("<value><boolean>0</boolean></value>");
        expect(encodeValue(3)).toBe("<value><int>3</int></value>");
        expect(encodeValue(1.5)).toBe("<value><double>1.5</double></value>");
        expect(encodeValue("a<b>&\"c\"")).toBe("<value><string>a&lt;b&gt;&amp;&quot;c&quot;</string></value>");
        expect(encodeValue(null)).toBe("<value><nil/></value>");
    });
    it("encodes arrays and structs", () => {
        expect(encodeValue([1, "x"])).toBe("<value><array><data><value><int>1</int></value><value><string>x</string></value></data></array></value>");
        expect(encodeValue({ a: 1 })).toBe("<value><struct><member><name>a</name><value><int>1</int></value></member></struct></value>");
    });
});
describe("buildMethodCall", () => {
    it("wraps params", () => {
        const xml = buildMethodCall("authenticate", ["db", "user", "key", {}]);
        expect(xml).toContain("<methodName>authenticate</methodName>");
        expect(xml).toContain("<string>db</string>");
        expect(xml).toContain("<struct></struct>");
    });
});
describe("parseXmlRpcResponse", () => {
    it("parses scalar results", () => {
        expect(parseXmlRpcResponse("<methodResponse><params><param><value><int>7</int></value></param></params></methodResponse>")).toBe(7);
        expect(parseXmlRpcResponse("<methodResponse><params><param><value><boolean>1</boolean></value></param></params></methodResponse>")).toBe(true);
        expect(parseXmlRpcResponse("<methodResponse><params><param><value><string>hi</string></value></param></params></methodResponse>")).toBe("hi");
        expect(parseXmlRpcResponse("<methodResponse><params><param><value><nil/></value></param></params></methodResponse>")).toBeNull();
    });
    it("parses arrays and structs", () => {
        const xml = "<methodResponse><params><param><value><array><data><value><int>1</int></value><value><int>2</int></value></data></array></value></param></params></methodResponse>";
        expect(parseXmlRpcResponse(xml)).toEqual([1, 2]);
        const s = "<methodResponse><params><param><value><struct><member><name>server_version</name><value><string>16.0</string></value></member></struct></value></param></params></methodResponse>";
        expect(parseXmlRpcResponse(s)).toEqual({ server_version: "16.0" });
    });
    it("throws on fault", () => {
        const xml = "<methodResponse><fault><value><struct><member><name>faultCode</name><value><int>1</int></value></member><member><name>faultString</name><value><string>bad</string></value></member></struct></value></fault></methodResponse>";
        expect(() => parseXmlRpcResponse(xml)).toThrow(/bad/);
    });
});
//# sourceMappingURL=xmlrpc-codec.test.js.map