import { EnvelopeCipher, keyFromMaterial } from "@shopify-odoo/crypto";
import type { OdooCredentials } from "./types.js";

/** Envelope-encrypted Odoo connection secret (apiKey). url/db/username not secret. */
export interface StoredOdooConnection {
  shopId: string;
  url: string;
  db: string;
  username: string;
  /** AES-256-GCM envelope ciphertext of apiKey. */
  apiKeyEnc: string;
  kid?: string;
}

function cipherFromEnv(env: NodeJS.ProcessEnv = process.env): EnvelopeCipher {
  const material = env["ENCRYPTION_MASTER_KEY"];
  if (!material) throw new Error("E_CRYPTO_NO_KEY: ENCRYPTION_MASTER_KEY not set");
  return new EnvelopeCipher(keyFromMaterial(material, env["ENCRYPTION_KEY_ID"] ?? "k1"), env["ENCRYPTION_KEY_ID"] ?? "k1");
}

/** Encrypt apiKey for storage. Never persist plaintext key. */
export function encryptOdooCredentials(creds: OdooCredentials & { shopId: string }, env: NodeJS.ProcessEnv = process.env): StoredOdooConnection {
  const c = cipherFromEnv(env);
  return {
    shopId: creds.shopId,
    url: creds.url,
    db: creds.db,
    username: creds.username,
    apiKeyEnc: c.encrypt(creds.apiKey),
  };
}

/** Decrypt apiKey in-memory for a single call. Do not log. */
export function decryptOdooCredentials(stored: StoredOdooConnection, env: NodeJS.ProcessEnv = process.env): OdooCredentials & { shopId: string } {
  const c = cipherFromEnv(env);
  return {
    shopId: stored.shopId,
    url: stored.url,
    db: stored.db,
    username: stored.username,
    apiKey: c.decrypt(stored.apiKeyEnc),
  };
}

/** Rotation: re-wrap ciphertext with the active key (Phase-1 crypto rotation). */
export function rotateOdooApiKeyEnvelope(apiKeyEnc: string, env: NodeJS.ProcessEnv = process.env): string {
  return cipherFromEnv(env).rewrap(apiKeyEnc);
}
