const SECRET_KEYS = [
    "apikey",
    "api_key",
    "key",
    "password",
    "passwd",
    "secret",
    "token",
    "authorization",
    "apikeyenc",
    "api_key_enc",
    "bridgesecret",
];
const PII_KEYS = ["email", "phone", "mobile", "street", "street2", "zip", "vat", "name", "firstname", "lastname"];
export function redactValue(key, value) {
    const k = key.toLowerCase();
    if (SECRET_KEYS.some((s) => k.includes(s)))
        return "[REDACTED_SECRET]";
    if (PII_KEYS.some((s) => k === s || k.endsWith("_" + s) || k.includes(s)))
        return "[REDACTED_PII]";
    return value;
}
export function redact(input, depth = 0) {
    if (depth > 8)
        return "[...]";
    if (Array.isArray(input))
        return input.map((v) => redact(v, depth + 1));
    if (input && typeof input === "object") {
        const out = {};
        for (const [k, v] of Object.entries(input)) {
            out[k] = redactValue(k, redact(v, depth + 1));
        }
        return out;
    }
    return input;
}
export function redactString(s) {
    return s
        .replace(/bearer\s+[A-Za-z0-9._-]+/gi, "bearer [REDACTED_SECRET]")
        .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
}
//# sourceMappingURL=redact.js.map