/**
 * Verify Shopify webhook HMAC-SHA256 (base64) over the raw request body.
 * Constant-time comparison. Returns false on any malformed input. Never logs secrets.
 */
export declare function verifyShopifyWebhookHmac(rawBody: string | Buffer, hmacHeader: string | undefined | null, secret: string): boolean;
//# sourceMappingURL=webhook-hmac.d.ts.map