import type { OdooMajorVersion, OdooVersionInfo } from "./types.js";
import { httpJson } from "./http.js";

const KNOWN_MAJORS: OdooMajorVersion[] = [16, 17, 18, 19, 20, 21, 22];

export function majorFromVersionString(version: string): OdooMajorVersion | null {
  const m = /(\d+)/.exec(version);
  if (!m) return null;
  const n = Number(m[1]);
  return (KNOWN_MAJORS as number[]).includes(n) ? (n as OdooMajorVersion) : null;
}

export function normalizeWebVersion(raw: unknown): OdooVersionInfo {
  const obj = (raw ?? {}) as { version?: string; version_info?: Array<number | string> };
  const version = obj.version ?? "";
  const versionInfo = Array.isArray(obj.version_info) ? obj.version_info : [];
  return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}

export function normalizeRpcVersion(raw: unknown): OdooVersionInfo {
  const obj = (raw ?? {}) as { server_version?: string; server_version_info?: Array<number | string>; server_serie?: string };
  const version = obj.server_version ?? obj.server_serie ?? "";
  const versionInfo = Array.isArray(obj.server_version_info) ? obj.server_version_info : [];
  return { version, version_info: versionInfo, major: majorFromVersionString(version), raw };
}

export async function fetchWebVersion(baseUrl: string): Promise<OdooVersionInfo | null> {
  try {
    const { status, body } = await httpJson(joinUrl(baseUrl, "/web/version"), { method: "GET" });
    if (status >= 200 && status < 300) return normalizeWebVersion(body);
    return null;
  } catch {
    return null;
  }
}

export function joinUrl(base: string, path: string): string {
  return base.replace(/\/+$/, "") + path;
}
