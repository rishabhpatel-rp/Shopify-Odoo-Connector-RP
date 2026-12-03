import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { type ShopifyOrderView } from "../mapping.js";
import type { HandlerContext, EntitySyncHandler } from "./types.js";
export interface OrderLinePlaceholder {
    kind: "tax" | "shipping" | "discount" | "product";
    title: string;
    amount: string;
    odooProductId?: number;
}
export interface OrderSyncPayload {
    direction: "shopify_to_odoo";
    shopifyOrder?: ShopifyOrderView;
    shopifyOrderGid?: string;
    /** Pre-resolved service product IDs for shipping/tax lines (mapping UI Phase 5). */
    serviceProducts?: {
        shipping?: number;
        tax?: number;
        discount?: number;
    };
    /** W4 paid trigger: invoice on paid. */
    paid?: boolean;
    /** Wave B1: create | update | paid | cancel | fulfill_note */
    operation?: "create" | "update" | "paid" | "cancel" | "fulfill_note";
}
export declare const ORDER_INVOICE_METHOD: "_create_invoices";
export declare const ORDER_INVOICE_METHOD_PUBLIC: "action_create_invoices";
export declare const ORDER_CONFIRM_METHOD: "action_confirm";
export declare const INVOICE_POST_METHOD: "action_post";
export declare const PAYMENT_REGISTER_MODEL: "account.payment.register";
export declare const PAYMENT_CREATE_METHOD: "action_create_payments";
export declare function buildOrderLinePlaceholders(order: ShopifyOrderView): OrderLinePlaceholder[];
/** Wave E2: fields contributed by matched rules (set_* actions). */
export interface OrderRuleEffects {
    skip: boolean;
    hold: boolean;
    skipReason?: string;
    orderExtra: OdooRecord;
    journalId?: number;
    tags: string[];
}
/** Evaluate per-shop order rules; honor skip/hold + set_* actions. */
export declare function applyOrderRules(ctx: HandlerContext, order: ShopifyOrderView | undefined, payload: unknown): OrderRuleEffects;
export declare const orderHandler: EntitySyncHandler<OrderSyncPayload>;
export declare function shopifyViewFromOdooOrder(order: OdooRecord, lines?: OdooRecord[]): ShopifyOrderView;
//# sourceMappingURL=orders.d.ts.map