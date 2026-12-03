import { OdooError } from "./types.js";
export function escapeXml(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
export function encodeValue(v) {
    if (v === null || v === undefined)
        return "<value><nil/></value>";
    if (typeof v === "boolean")
        return `<value><boolean>${v ? "1" : "0"}</boolean></value>`;
    if (typeof v === "number") {
        if (Number.isInteger(v))
            return `<value><int>${v}</int></value>`;
        return `<value><double>${v}</double></value>`;
    }
    if (typeof v === "string")
        return `<value><string>${escapeXml(v)}</string></value>`;
    if (Array.isArray(v)) {
        return `<value><array><data>${v.map(encodeValue).join("")}</data></array></value>`;
    }
    if (v instanceof Date)
        return `<value><dateTime.iso8601>${v.toISOString()}</dateTime.iso8601></value>`;
    if (typeof v === "object") {
        const members = Object.entries(v)
            .map(([k, val]) => `<member><name>${escapeXml(k)}</name>${encodeValue(val)}</member>`)
            .join("");
        return `<value><struct>${members}</struct></value>`;
    }
    return `<value><string>${escapeXml(String(v))}</string></value>`;
}
export function buildMethodCall(method, params) {
    const body = params.map((p) => `<param>${encodeValue(p)}</param>`).join("");
    return `<?xml version="1.0"?><methodCall><methodName>${escapeXml(method)}</methodName><params>${body}</params></methodCall>`;
}
export function parseXmlRpcResponse(xml) {
    const trimmed = xml.trim();
    const faultMatch = /<fault>([\s\S]*?)<\/fault>/i.exec(trimmed);
    if (faultMatch) {
        const fault = parseValue(extractInner(faultMatch[1] ?? "", "value"));
        throw new OdooError("E_ODOO_XMLRPC_FAULT", fault.faultString ?? "XML-RPC fault", { cause: fault });
    }
    const paramsMatch = /<params>([\s\S]*?)<\/params>/i.exec(trimmed);
    if (!paramsMatch)
        return null;
    const paramMatch = /<param>([\s\S]*?)<\/param>/i.exec(paramsMatch[1] ?? "");
    if (!paramMatch)
        return null;
    return parseValue(extractInner(paramMatch[1] ?? "", "value"));
}
function extractInner(haystack, tag) {
    const openRe = new RegExp(`<${tag}(?:\\s[^>]*)?>`, "i");
    const open = openRe.exec(haystack);
    if (!open)
        return "";
    const start = open.index + open[0].length;
    const closeTag = `</${tag}>`;
    const lower = haystack.toLowerCase();
    const closeLower = closeTag.toLowerCase();
    let depth = 1;
    let i = start;
    while (i < haystack.length && depth > 0) {
        const nextOpen = lower.indexOf(`<${tag.toLowerCase()}`, i);
        const nextClose = lower.indexOf(closeLower, i);
        if (nextClose === -1)
            return haystack.slice(start).trim();
        if (nextOpen !== -1 && nextOpen < nextClose && !lower.startsWith(`${tag.toLowerCase()}/`, nextOpen + 1)) {
            // self-closing <tag/> doesn't change depth
            const gt = lower.indexOf(">", nextOpen);
            const selfClosing = gt !== -1 && lower.charAt(gt - 1) === "/";
            if (!selfClosing)
                depth++;
            i = nextOpen + tag.length + 1;
        }
        else {
            depth--;
            i = nextClose + closeLower.length;
        }
    }
    return haystack.slice(start, i - closeLower.length).trim();
}
function parseValue(inner) {
    const s = inner.trim();
    let m;
    if ((m = /^<boolean[^>]*>([\s\S]*?)<\/boolean>/i.exec(s)))
        return m[1]?.trim() === "1";
    if ((m = /^<(int|i4|i8|nil)[^>]*>([\s\S]*?)<\/\1>/i.exec(s))) {
        if (m[1]?.toLowerCase() === "nil")
            return null;
        return Number(m[2]?.trim() ?? "0");
    }
    if (/^<nil\s*\/?>/i.test(s))
        return null;
    if ((m = /^<double[^>]*>([\s\S]*?)<\/double>/i.exec(s)))
        return Number(m[1]?.trim() ?? "0");
    if ((m = /^<string[^>]*>([\s\S]*?)<\/string>/i.exec(s)))
        return unescapeXml(m[1] ?? "");
    if ((m = /^<base64[^>]*>([\s\S]*?)<\/base64>/i.exec(s)))
        return Buffer.from(m[1]?.trim() ?? "", "base64").toString("utf8");
    if ((m = /^<dateTime\.iso8601[^>]*>([\s\S]*?)<\/dateTime\.iso8601>/i.exec(s)))
        return m[1]?.trim() ?? null;
    if ((m = /^<array[^>]*>([\s\S]*?)<\/array>/i.exec(s))) {
        const data = extractInner(m[1] ?? "", "data");
        return splitValues(data).map((v) => parseValue(extractInner(v, "value")));
    }
    if ((m = /^<struct[^>]*>([\s\S]*?)<\/struct>/i.exec(s))) {
        const out = {};
        const memberRe = /<member>([\s\S]*?)<\/member>/gi;
        let mm;
        const body = m[1] ?? "";
        while ((mm = memberRe.exec(body))) {
            const name = unescapeXml(extractInner(mm[1] ?? "", "name"));
            const valInner = extractInner(mm[1] ?? "", "value");
            out[name] = parseValue(valInner);
        }
        return out;
    }
    // bare string value
    return unescapeXml(s);
}
function splitValues(data) {
    // Must use depth-aware splitting because Odoo search_read returns arrays of structs,
    // where each <value><struct>...</struct></value> itself contains nested <value> tags.
    // A regex with [\s\S]*? stops at the first </value> (the inner one), not the outer one.
    const out = [];
    const lower = data.toLowerCase();
    let pos = 0;
    while (pos < data.length) {
        const start = lower.indexOf("<value", pos);
        if (start === -1)
            break;
        // Use depth-aware extractInner to get the full content of this <value>
        const inner = extractInner(data.slice(start), "value");
        const openTagEnd = data.indexOf(">", start);
        if (openTagEnd === -1)
            break;
        const fullLen = (openTagEnd - start + 1) + inner.length + "</value>".length;
        out.push(data.slice(start, start + fullLen));
        pos = start + fullLen;
    }
    return out;
}
function unescapeXml(s) {
    return s
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}
//# sourceMappingURL=xmlrpc-codec.js.map