import type { EntitySyncHandler } from "./types.js";
/** Subset of ShopifyPaymentsPayout + balance transactions (Admin API). */
export interface PayoutBalanceLine {
    type: "charge" | "refund" | "fee" | "adjustment" | "transfer" | "other";
    amount: string;
    currencyCode: string;
    shopifyBalanceTransactionGid?: string;
}
export interface PayoutSyncPayload {
    direction: "shopify_to_odoo";
    shopifyPayoutGid: string;
    status?: string;
    issuedAt?: string;
    netAmount: string;
    currencyCode: string;
    lines: PayoutBalanceLine[];
    /** Mapped journal IDs from JournalMapping. */
    journals?: {
        bank?: number;
        clearing?: number;
        fees?: number;
        refunds?: number;
    };
}
export declare function buildPayoutJournalLines(payload: PayoutSyncPayload): Array<{
    debit: number;
    credit: number;
    name: string;
}>;
export declare const payoutHandler: EntitySyncHandler<PayoutSyncPayload>;
//# sourceMappingURL=payouts.d.ts.map