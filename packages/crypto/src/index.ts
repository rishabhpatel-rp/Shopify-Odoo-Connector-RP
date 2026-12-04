import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual, createHmac, scryptSync } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;
const VERSION = 1;

export interface EnvelopeCiphertext {
  v: number;
  kid: string;
  iv: string;
  tag: string;
  ct: string;
}

export interface MasterKey {
  kid: string;
  key: Buffer;
}

function b64(b: Buffer): string {
  return b.toString("base64");
}
function unb64(s: string): Buffer {
  return Buffer.from(s, "base64");
}

function envSalt(): string {
  return process.env["ENCRYPTION_KEY_SALT"] ?? "";
}

function scryptSalt(kid: string, envSaltValue: string): string {
  return `shopify-odoo-connector:${kid}:${envSaltValue}`;
}

export function keyFromMaterial(material: string, kid = "k1"): MasterKey {
  const trimmed = material.trim();
  let key: Buffer;
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    const raw = unb64(trimmed);
    key = raw.length === KEY_LEN ? raw : scryptSync(trimmed, scryptSalt(kid, envSalt()), KEY_LEN);
  } else {
    key = scryptSync(trimmed, scryptSalt(kid, envSalt()), KEY_LEN);
  }
  return { kid, key };
}

export function generateMasterKey(kid = "k1"): { material: string; key: MasterKey } {
  const key = randomBytes(KEY_LEN);
  return { material: b64(key), key: { kid, key } };
}

export class EnvelopeCipher {
  private keys = new Map<string, Buffer>();
  private activeKid: string;

  constructor(keys: MasterKey[] | MasterKey, activeKid?: string) {
    const list = Array.isArray(keys) ? keys : [keys];
    if (list.length === 0) throw new Error("EnvelopeCipher requires at least one key");
    for (const k of list) this.keys.set(k.kid, k.key);
    this.activeKid = activeKid ?? list[list.length - 1]!.kid;
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): EnvelopeCipher {
    const material = env["ENCRYPTION_MASTER_KEY"];
    if (!material) throw new Error("E_CRYPTO_NO_KEY: ENCRYPTION_MASTER_KEY not set");
    const active = keyFromMaterial(material, env["ENCRYPTION_KEY_ID"] ?? "k1");
    const keys: MasterKey[] = [active];
    const previous = env["ENCRYPTION_MASTER_KEY_PREVIOUS"];
    if (previous) keys.unshift(keyFromMaterial(previous, env["ENCRYPTION_KEY_ID_PREVIOUS"] ?? "k0"));
    return new EnvelopeCipher(keys, active.kid);
  }

  encrypt(plaintext: string): string {
    const key = this.keys.get(this.activeKid)!;
    const iv = randomBytes(IV_LEN);
    const cipher = createCipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
    const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const env: EnvelopeCiphertext = { v: VERSION, kid: this.activeKid, iv: b64(iv), tag: b64(tag), ct: b64(ct) };
    return Buffer.from(JSON.stringify(env), "utf8").toString("base64");
  }

  decrypt(token: string): string {
    let env: EnvelopeCiphertext;
    try {
      env = JSON.parse(Buffer.from(token, "base64").toString("utf8")) as EnvelopeCiphertext;
    } catch {
      throw new Error("E_CRYPTO_MALFORMED");
    }
    const key = this.keys.get(env.kid);
    if (!key) throw new Error("E_CRYPTO_UNKNOWN_KEY");
    try {
      const decipher = createDecipheriv(ALGO, key, unb64(env.iv), { authTagLength: TAG_LEN });
      decipher.setAuthTag(unb64(env.tag));
      return Buffer.concat([decipher.update(unb64(env.ct)), decipher.final()]).toString("utf8");
    } catch {
      throw new Error("E_CRYPTO_AUTH_FAILED");
    }
  }

  rewrap(token: string): string {
    return this.encrypt(this.decrypt(token));
  }
}

export const SECRET_FIELDS = ["accessTokenEnc", "apiKeyEnc", "bridgeSecretEnc", "clientSecret", "apiKey", "accessToken", "password"] as const;

export function isSecretField(name: string): boolean {
  const n = name.toLowerCase();
  return SECRET_FIELDS.some((f) => n.includes(f.toLowerCase())) || n.includes("token") || n.includes("secret") || n.includes("key");
}

export function redactSecrets<T>(input: T, depth = 0): T {
  if (depth > 8 || input == null) return input;
  if (Array.isArray(input)) return input.map((v) => redactSecrets(v, depth + 1)) as unknown as T;
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      out[k] = isSecretField(k) ? "[REDACTED]" : redactSecrets(v, depth + 1);
    }
    return out as T;
  }
  return input;
}

export function hmacSha256(secret: string, rawBody: string | Buffer): string {
  return createHmac("sha256", secret).update(rawBody).digest("base64");
}

export function verifyHmacSha256(secret: string, rawBody: string | Buffer, providedBase64: string): boolean {
  let provided: Buffer;
  try {
    provided = unb64(providedBase64.trim());
  } catch {
    return false;
  }
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}
