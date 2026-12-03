import { httpJson } from "./http.js";
const KNOWN_MAJORS = [16, 17, 18, 19, 20, 21, 22];
export function majorFromVersionString(version) {
    const m = /(\d+)/.exec(version);
    if (!m)
        return null;
    const n = Number(m[1]);
    return KNOWN_MAJORS.includes(n) ? n : null;
}
export function normalizeWebVersion(raw) {
    const obj = (raw ?? {});
    const version = obj.version ?? "";
    const versionInfo = Array.isArray(obj.version_info) ? obj.version_info : [];
    return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}
export function normalizeRpcVersion(raw) {
    const obj = (raw ?? {});
    const version = obj.server_version ?? obj.server_serie ?? "";
    const versionInfo = Array.isArray(obj.server_version_info) ? obj.server_version_info : [];
    return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}
export async function fetchWebVersion(baseUrl) {
    try {
        const { status, body } = await httpJson(joinUrl(baseUrl, "/web/version"), { method: "GET" });
        if (status >= 200 && status < 300)
            return normalizeWebVersion(body);
        return null;
    }
    catch {
        return null;
    }
}
export function joinUrl(base, path) {
    return base.replace(/\/+$/, "") + path;
}
//# sourceMappingURL=version.js.map