import type { ShopifyProductView, ShopifyCustomerView } from "./mapping.js";
/** W1 products — real, parameterized `productSet` (validated shopify-dev 2026-10). */
export declare const PRODUCT_SET_MUTATION = "mutation productSet($input: ProductSetInput!, $synchronous: Boolean) {\n  productSet(input: $input, synchronous: $synchronous) {\n    product { id title handle status }\n    userErrors { field message }\n  }\n}";
export interface ProductSetInput {
    id?: string;
    title: string;
    handle?: string;
    vendor?: string;
    productType?: string;
    status?: "ACTIVE" | "ARCHIVED" | "DRAFT";
    productOptions?: Array<{
        name: string;
        values: Array<{
            name: string;
        }>;
    }>;
    variants?: Array<{
        optionValues?: Array<{
            optionName: string;
            name: string;
        }>;
        price?: string;
        sku?: string;
    }>;
    /** R8: FileSetInput list; `originalSource` staged-upload `resourceUrl`. */
    files?: Array<{
        originalSource: string;
        alt?: string;
        id?: string;
    }>;
}
/** R8: stagedUploadsCreate (validated shopify-dev 2026-10). */
export declare const STAGED_UPLOADS_CREATE_MUTATION = "mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {\n  stagedUploadsCreate(input: $input) {\n    stagedTargets { url resourceUrl parameters { name value } }\n    userErrors { field message }\n  }\n}";
export interface StagedUploadTarget {
    url: string;
    resourceUrl: string;
    parameters: Array<{
        name: string;
        value: string;
    }>;
}
/** Build ProductSetInput from a normalized product view. `existingGid` → update. */
export declare function productSetInputFromView(view: ShopifyProductView, existingGid?: string | null): ProductSetInput;
/** W2 customers — parameterized customerCreate/customerUpdate (validated shopify-dev 2026-10). */
export declare const CUSTOMER_CREATE_MUTATION = "mutation customerCreate($input: CustomerInput!) {\n  customerCreate(input: $input) { customer { id } userErrors { field message } }\n}";
export declare const CUSTOMER_UPDATE_MUTATION = "mutation customerUpdate($input: CustomerInput!) {\n  customerUpdate(input: $input) { customer { id } userErrors { field message } }\n}";
export declare function customerInputFromView(view: ShopifyCustomerView, existingGid?: string | null): Record<string, unknown>;
/** W3 inventory — real `inventorySetQuantities` + `@idempotent` + `changeFromQuantity` (validated shopify-dev 2026-10). */
export declare const INVENTORY_SET_QUANTITIES_MUTATION = "mutation inventorySetQuantities($input: InventorySetQuantitiesInput!, $idempotencyKey: String!) {\n  inventorySetQuantities(input: $input) @idempotent(key: $idempotencyKey) {\n    inventoryAdjustmentGroup { id changes { name delta quantityAfterChange } }\n    userErrors { code field message }\n  }\n}";
export interface InventorySetQuantitiesInput {
    name: "available" | "on_hand";
    reason: string;
    referenceDocumentUri?: string;
    quantities: Array<{
        inventoryItemId: string;
        locationId: string;
        quantity: number;
        changeFromQuantity: number | null;
    }>;
}
export declare function inventorySetQuantitiesInput(args: {
    inventoryItemId: string;
    locationId: string;
    quantity: number;
    changeFromQuantity: number | null;
    name?: "available" | "on_hand";
    reason?: string;
    referenceDocumentUri?: string;
}): InventorySetQuantitiesInput;
//# sourceMappingURL=operations.d.ts.map