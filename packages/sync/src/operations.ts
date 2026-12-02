import type { ShopifyProductView, ShopifyCustomerView } from "./mapping.js";

/** W1 products — real, parameterized `productSet` (validated shopify-dev 2026-10). */
export const PRODUCT_SET_MUTATION = `mutation productSet($input: ProductSetInput!, $synchronous: Boolean) {
  productSet(input: $input, synchronous: $synchronous) {
    product { id title handle status }
    userErrors { field message }
  }
}`;

export interface ProductSetInput {
  id?: string;
  title: string;
  handle?: string;
  vendor?: string;
  productType?: string;
  status?: "ACTIVE" | "ARCHIVED" | "DRAFT";
  productOptions?: Array<{ name: string; values: Array<{ name: string }> }>;
  variants?: Array<{ optionValues?: Array<{ optionName: string; name: string }>; price?: string; sku?: string }>;
  /** R8: FileSetInput list; `originalSource` staged-upload `resourceUrl`. */
  files?: Array<{ originalSource: string; alt?: string; id?: string }>;
}

/** R8: stagedUploadsCreate (validated shopify-dev 2026-10). */
export const STAGED_UPLOADS_CREATE_MUTATION = `mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
  stagedUploadsCreate(input: $input) {
    stagedTargets { url resourceUrl parameters { name value } }
    userErrors { field message }
  }
}`;

export interface StagedUploadTarget {
  url: string;
  resourceUrl: string;
  parameters: Array<{ name: string; value: string }>;
}

/** Build ProductSetInput from a normalized product view. `existingGid` → update. */
export function productSetInputFromView(view: ShopifyProductView, existingGid?: string | null): ProductSetInput {
  const input: ProductSetInput = {
    title: view.title,
    handle: view.handle,
    status: view.status,
    ...(view.vendor ? { vendor: view.vendor } : {}),
    ...(view.productType ? { productType: view.productType } : {}),
  };
  if (existingGid) input.id = existingGid;

  // collect options across variants
  const optionMap = new Map<string, Set<string>>();
  for (const v of view.variants) {
    for (const o of v.selectedOptions) {
      if (!optionMap.has(o.name)) optionMap.set(o.name, new Set());
      optionMap.get(o.name)!.add(o.value);
    }
  }
  if (optionMap.size > 0) {
    input.productOptions = [...optionMap.entries()].map(([name, vals]) => ({ name, values: [...vals].map((n) => ({ name: n })) }));
    input.variants = view.variants.map((v) => ({
      optionValues: v.selectedOptions.map((o) => ({ optionName: o.name, name: o.value })),
      price: v.price,
      ...(v.sku ? { sku: v.sku } : {}),
    }));
  } else {
    // single-variant
    input.variants = view.variants.slice(0, 1).map((v) => ({ price: v.price, ...(v.sku ? { sku: v.sku } : {}) }));
  }
  return input;
}

/** W2 customers — parameterized customerCreate/customerUpdate (validated shopify-dev 2026-10). */
export const CUSTOMER_CREATE_MUTATION = `mutation customerCreate($input: CustomerInput!) {
  customerCreate(input: $input) { customer { id } userErrors { field message } }
}`;

export const CUSTOMER_UPDATE_MUTATION = `mutation customerUpdate($input: CustomerInput!) {
  customerUpdate(input: $input) { customer { id } userErrors { field message } }
}`;

export function customerInputFromView(view: ShopifyCustomerView, existingGid?: string | null): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  if (view.firstName) input["firstName"] = view.firstName;
  if (view.lastName) input["lastName"] = view.lastName;
  if (view.email) input["email"] = view.email;
  if (view.phone) input["phone"] = view.phone;
  if (existingGid) input["id"] = existingGid;
  return input;
}

/** W3 inventory — real `inventorySetQuantities` + `@idempotent` + `changeFromQuantity` (validated shopify-dev 2026-10). */
export const INVENTORY_SET_QUANTITIES_MUTATION = `mutation inventorySetQuantities($input: InventorySetQuantitiesInput!, $idempotencyKey: String!) {
  inventorySetQuantities(input: $input) @idempotent(key: $idempotencyKey) {
    inventoryAdjustmentGroup { id changes { name delta quantityAfterChange } }
    userErrors { code field message }
  }
}`;

export interface InventorySetQuantitiesInput {
  name: "available" | "on_hand";
  reason: string;
  referenceDocumentUri?: string;
  quantities: Array<{ inventoryItemId: string; locationId: string; quantity: number; changeFromQuantity: number | null }>;
}

export function inventorySetQuantitiesInput(args: {
  inventoryItemId: string;
  locationId: string;
  quantity: number;
  changeFromQuantity: number | null;
  name?: "available" | "on_hand";
  reason?: string;
  referenceDocumentUri?: string;
}): InventorySetQuantitiesInput {
  return {
    name: args.name ?? "available",
    reason: args.reason ?? "correction",
    ...(args.referenceDocumentUri ? { referenceDocumentUri: args.referenceDocumentUri } : {}),
    quantities: [{ inventoryItemId: args.inventoryItemId, locationId: args.locationId, quantity: args.quantity, changeFromQuantity: args.changeFromQuantity }],
  };
}
