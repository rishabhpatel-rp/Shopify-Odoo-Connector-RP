import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { createHash } from "node:crypto";
import { odooProductToShopify, type ShopifyProductView } from "../mapping.js";
import type { ProductSyncSettings } from "../settings.js";
import { PRODUCT_SET_MUTATION, STAGED_UPLOADS_CREATE_MUTATION, productSetInputFromView } from "../operations.js";
import type { HandlerContext, HandlerPlannedWrite, HandlerResult, EntitySyncHandler } from "./types.js";

/**
 * Shopify product option limits — VERIFY live merchant tier before production import (plan §10.1, docs/VERIFIED_FACTS.md).
 * Standard storefront limit is historically 3 options / 100 variants; Plus may differ.
 */
export const SHOPIFY_PRODUCT_OPTION_LIMIT = 3;

export const SHOPIFY_PRODUCT_VARIANT_SOFT_CAP = 100;

export interface ProductSyncPayload {
  direction: "odoo_to_shopify" | "shopify_to_odoo";
  odooTemplate?: OdooRecord;
  odooVariants?: OdooRecord[];
  shopifyProduct?: ShopifyProductView;
  shopifyProductGid?: string;
}

function withOwnershipHash(result: HandlerResult, ownershipHash: string | undefined): HandlerResult {
  if (ownershipHash === undefined) return result;
  return { ...result, ownershipHash };
}

export function computeProductOwnershipHash(view: ShopifyProductView, master: ProductSyncSettings["master"]): string {
  const canonical = JSON.stringify({
    master,
    title: view.title,
    handle: view.handle,
    sku: view.sku,
    status: view.status,
    variantCount: view.variants.length,
    optionCount: view.variants[0]?.selectedOptions.length ?? 0,
  });
  return createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function templateFromShopify(view: ShopifyProductView): OdooRecord {
  return {
    name: view.title,
    default_code: view.sku ?? false,
    list_price: Number.parseFloat(view.price) || 0,
    sale_ok: view.status === "ACTIVE",
    active: view.status !== "ARCHIVED",
    type: "product",
  };
}

function variantsFromShopify(view: ShopifyProductView): OdooRecord[] {
  return view.variants.map((v) => ({
    name: v.title,
    default_code: v.sku ?? false,
    list_price: Number.parseFloat(v.price) || 0,
  }));
}

function planProductWrites(
  payload: ProductSyncPayload,
  settings: ProductSyncSettings,
): { planned: HandlerPlannedWrite[]; view: ShopifyProductView | null; ownershipHash?: string } {
  const planned: HandlerPlannedWrite[] = [];

  if (payload.direction === "odoo_to_shopify" && payload.odooTemplate) {
    const view = odooProductToShopify(payload.odooTemplate, payload.odooVariants ?? []);
    const optionNames = new Set<string>();
    for (const v of view.variants) {
      for (const o of v.selectedOptions) optionNames.add(o.name);
    }
    if (optionNames.size > SHOPIFY_PRODUCT_OPTION_LIMIT) {
      planned.push({
        system: "shopify",
        action: `policy:${settings.variantOptionLimitPolicy}`,
        summary: `Option count ${String(optionNames.size)} exceeds limit ${String(SHOPIFY_PRODUCT_OPTION_LIMIT)}`,
      });
    }
    if (view.variants.length > SHOPIFY_PRODUCT_VARIANT_SOFT_CAP) {
      planned.push({
        system: "shopify",
        action: `policy:variant_cap`,
        summary: `Variant count ${String(view.variants.length)} exceeds soft cap ${String(SHOPIFY_PRODUCT_VARIANT_SOFT_CAP)}`,
      });
    }
    planned.push({
      system: "shopify",
      action: "productSet",
      model: "Product",
      summary: `Upsert product handle=${view.handle} variants=${String(view.variants.length)}`,
    });
    const ownershipHash = computeProductOwnershipHash(view, settings.master);
    return { planned, view, ownershipHash };
  }

  if (payload.direction === "shopify_to_odoo" && payload.shopifyProduct) {
    const tmpl = templateFromShopify(payload.shopifyProduct);
    const variants = variantsFromShopify(payload.shopifyProduct);
    planned.push({
      system: "odoo",
      action: "write",
      model: "product.template",
      summary: `Upsert template name=${String(tmpl["name"])}`,
    });
    for (const v of variants) {
      planned.push({
        system: "odoo",
        action: "write",
        model: "product.product",
        summary: `Upsert variant name=${String(v["name"])}`,
      });
    }
    const ownershipHash = computeProductOwnershipHash(payload.shopifyProduct, settings.master);
    return { planned, view: payload.shopifyProduct, ownershipHash };
  }

  return { planned, view: null };
}

async function applyProductWrites(
  ctx: HandlerContext,
  payload: ProductSyncPayload,
  planned: HandlerPlannedWrite[],
  syncImages = false,
): Promise<number> {
  let applied = 0;
  for (const w of planned) {
    if (w.action.startsWith("policy:")) continue;
    if (w.system === "odoo" && payload.direction === "shopify_to_odoo" && payload.shopifyProduct) {
      if (w.model === "product.template") {
        await ctx.odoo.create("product.template", templateFromShopify(payload.shopifyProduct));
        applied += 1;
      } else if (w.model === "product.product") {
        const variants = variantsFromShopify(payload.shopifyProduct);
        for (const v of variants) {
          await ctx.odoo.create("product.product", v);
          applied += 1;
        }
      }
    }
    if (w.system === "shopify" && payload.direction === "odoo_to_shopify" && payload.odooTemplate) {
      const view = odooProductToShopify(payload.odooTemplate, payload.odooVariants ?? []);
      const input = productSetInputFromView(view, payload.shopifyProductGid ?? null);
      // R8: product images via staged upload → productSet files.
      if (syncImages) {
        const staged = await stageOdooImage(ctx, payload.odooTemplate);
        if (staged) input.files = [{ originalSource: staged, alt: view.title }];
      }
      const result = await ctx.shopify.graphql<{ productSet?: { userErrors?: { message: string }[] } }>(
        PRODUCT_SET_MUTATION,
        { input, synchronous: true },
      );
      const errs = result.data?.productSet?.userErrors ?? [];
      if (errs.length > 0) throw new Error(`productSet userErrors: ${errs.map((e) => e.message).join("; ")}`);
      applied += 1;
    }
  }
  return applied;
}

/** R8: Odoo `image_1920` (base64) → stagedUploadsCreate IMAGE → POST binary → `resourceUrl`. */
async function stageOdooImage(ctx: HandlerContext, template: OdooRecord): Promise<string | null> {
  const b64 = template["image_1920"];
  if (typeof b64 !== "string" || b64.length === 0 || b64 === "false") return null;
  const base64 = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (bytes.length === 0) return null;
  const filename = `${String(template["name"] ?? template["default_code"] ?? "product").replace(/[^a-zA-Z0-9._-]+/g, "-")}.png`;
  const staged = await ctx.shopify.graphql<{ stagedUploadsCreate?: { stagedTargets?: Array<{ url: string; resourceUrl: string; parameters: Array<{ name: string; value: string }> }>; userErrors?: Array<{ message: string }> } }>(
    STAGED_UPLOADS_CREATE_MUTATION,
    { input: [{ filename, mimeType: "image/png", httpMethod: "POST", resource: "IMAGE", fileSize: String(bytes.length) }] },
  );
  const errs = staged.data?.stagedUploadsCreate?.userErrors ?? staged.userErrors ?? [];
  if (errs.length > 0) throw new Error(`stagedUploadsCreate userErrors: ${errs.map((e) => e.message).join("; ")}`);
  const target = staged.data?.stagedUploadsCreate?.stagedTargets?.[0];
  if (!target?.url || !target.resourceUrl) return null;
  // POST multipart form to staged target. `fetch` global.
  const form = new FormData();
  for (const p of target.parameters ?? []) form.append(p.name, p.value);
  form.append("file", new Blob([bytes], { type: "image/png" }), filename);
  const up = await fetch(target.url, { method: "POST", body: form });
  if (!up.ok) throw new Error(`staged upload POST failed ${up.status}`);
  return target.resourceUrl;
}

export const productHandler: EntitySyncHandler<ProductSyncPayload> = {
  entityType: "product",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.product;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "product",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "product sync disabled",
      };
    }

    const { planned, ownershipHash } = planProductWrites(payload, settings);
    if (planned.length === 0) {
      return {
        ok: false,
        entityType: "product",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Missing odooTemplate or shopifyProduct for direction"],
      };
    }

    const policyHit = planned.some((p) => p.action.startsWith("policy:"));
    if (policyHit && settings.variantOptionLimitPolicy === "reject") {
      return withOwnershipHash(
        {
          ok: false,
          entityType: "product",
          dryRun: ctx.dryRun,
          writesPlanned: planned,
          writesApplied: 0,
          errors: ["Variant/option policy rejected sync"],
        },
        ownershipHash,
      );
    }

    if (ctx.dryRun) {
      ctx.log("info", "product dry-run", { planned: planned.length, ownershipHash });
      return withOwnershipHash(
        {
          ok: true,
          entityType: "product",
          dryRun: true,
          writesPlanned: planned,
          writesApplied: 0,
        },
        ownershipHash,
      );
    }

    const writesApplied = await applyProductWrites(ctx, payload, planned, settings.syncImages);
    return withOwnershipHash(
      {
        ok: true,
        entityType: "product",
        dryRun: false,
        writesPlanned: planned,
        writesApplied,
      },
      ownershipHash,
    );
  },
};