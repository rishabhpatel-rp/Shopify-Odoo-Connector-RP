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
export declare function keyFromMaterial(material: string, kid?: string): MasterKey;
export declare function generateMasterKey(kid?: string): {
    material: string;
    key: MasterKey;
};
export declare class EnvelopeCipher {
    private keys;
    private activeKid;
    constructor(keys: MasterKey[] | MasterKey, activeKid?: string);
    static fromEnv(env?: NodeJS.ProcessEnv): EnvelopeCipher;
    encrypt(plaintext: string): string;
    decrypt(token: string): string;
    rewrap(token: string): string;
}
export declare const SECRET_FIELDS: readonly ["accessTokenEnc", "apiKeyEnc", "bridgeSecretEnc", "clientSecret", "apiKey", "accessToken", "password"];
export declare function isSecretField(name: string): boolean;
export declare function redactSecrets<T>(input: T, depth?: number): T;
export declare function hmacSha256(secret: string, rawBody: string | Buffer): string;
export declare function verifyHmacSha256(secret: string, rawBody: string | Buffer, providedBase64: string): boolean;
//# sourceMappingURL=index.d.ts.map