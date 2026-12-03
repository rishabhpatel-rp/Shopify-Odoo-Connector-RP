import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { createHash } from "node:crypto";
import { odooProductToShopify, type ShopifyProductView } from "../mapping.js";
import { evaluateRules } from "../rules/engine.js";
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
  /** Wave D1: create | update | delete */
  operation?: "create" | "update" | "delete";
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

function templateFromShopify(view: ShopifyProductView, odooMajorVersion?: number): OdooRecord {
  // Odoo 18+ renamed `type:"product"` → `type:"consu"` + `is_storable`; `type:"product"` 422s on 18/19.
  const modern = odooMajorVersion !== undefined && odooMajorVersion >= 18;
  return {
    name: view.title,
    default_code: view.sku ?? false,
    list_price: Number.parseFloat(view.price) || 0,
    sale_ok: view.status === "ACTIVE",
    active: view.status !== "ARCHIVED",
    type: modern ? "consu" : "product",
    ...(modern ? { is_storable: true } : {}),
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
): Promise<{ applied: number; odooId?: string; odooModel?: string }> {
  let applied = 0;
  let odooId: string | undefined;
  let odooModel: string | undefined;
  for (const w of planned) {
    if (w.action.startsWith("policy:")) continue;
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
      if (typeof payload.odooTemplate["id"] === "number") {
        odooId = String(payload.odooTemplate["id"]);
        odooModel = "product.template";
      }
    }
  }
  // Wave D1: shopify→odoo ONCE (fix N×N); upsert template+variants; delete→archive never create.
  if (payload.direction === "shopify_to_odoo" && payload.shopifyProduct) {
    const r = await applyShopifyToOdoo(ctx, payload);
    applied += r.applied;
    if (r.templateId != null) {
      odooId = String(r.templateId);
      odooModel = "product.template";
    }
  }
  if (odooId && odooModel) return { applied, odooId, odooModel };
  return { applied };
}

async function resolveTemplateId(ctx: HandlerContext, view: ShopifyProductView): Promise<number | null> {
  // Prefer EntityLink / hydrated odooId — name/SKU match can hit the wrong template.
  if (typeof view.odooId === "number" && Number.isFinite(view.odooId)) return view.odooId;
  const sku = view.sku ?? view.variants.find((v) => v.sku)?.sku ?? null;
  if (sku) { const r = await ctx.odoo.searchRead("product.template", [["default_code", "=", sku]], ["id"], 1); const id = r[0]?.["id"]; if (typeof id === "number") return id; }
  const r = await ctx.odoo.searchRead("product.template", [["name", "=", view.title]], ["id"], 1); const id = r[0]?.["id"];
  return typeof id === "number" ? id : null;
}

/** On update, never send type/is_storable — Odoo UserError if stock moves reserve the product. */
function templateValsForUpdate(vals: OdooRecord): OdooRecord {
  const next: OdooRecord = { ...vals };
  delete next["type"];
  delete next["is_storable"];
  return next;
}

async function applyShopifyToOdoo(
  ctx: HandlerContext,
  payload: ProductSyncPayload,
): Promise<{ applied: number; templateId: number | null }> {
  const view = payload.shopifyProduct!;
  if (payload.operation === "delete") { // D1.3 never create
    const id = await resolveTemplateId(ctx, view);
    if (id == null) return { applied: 0, templateId: null };
    if (ctx.settings.product.archiveOnUnlink) {
      await ctx.odoo.write("product.template", [id], { active: false });
      return { applied: 1, templateId: id };
    }
    return { applied: 0, templateId: id };
  }
  const templateVals = templateFromShopify(view, ctx.odoo.odooMajorVersion);
  const existingId = await resolveTemplateId(ctx, view);
  let templateId: number; let applied = 0;
  if (existingId != null) {
    await ctx.odoo.write("product.template", [existingId], templateValsForUpdate(templateVals));
    templateId = existingId;
    applied += 1;
  }
  else { templateId = await ctx.odoo.create("product.template", templateVals); applied += 1; }
  for (const v of variantsFromShopify(view)) { // variants once, match by sku; no N×N
    let vid: number | undefined;
    if (v["default_code"]) {
      const vr = await ctx.odoo.searchRead(
        "product.product",
        [["default_code", "=", v["default_code"]], ["product_tmpl_id", "=", templateId]],
        ["id"],
        1,
      );
      if (typeof vr[0]?.["id"] === "number") vid = vr[0]["id"] as number;
    }
    // Single-variant templates: SKU rename must update the existing row, not create
    // (Odoo unique on product_tmpl_id+combination_indices).
    if (vid == null) {
      const siblings = await ctx.odoo.searchRead(
        "product.product",
        [["product_tmpl_id", "=", templateId]],
        ["id"],
        2,
      );
      if (siblings.length === 1 && typeof siblings[0]?.["id"] === "number") {
        vid = siblings[0]["id"] as number;
      }
    }
    if (typeof vid === "number") {
      await ctx.odoo.write("product.product", [vid], { ...v, product_tmpl_id: templateId });
    } else {
      await ctx.odoo.create("product.product", { ...v, product_tmpl_id: templateId });
    }
    applied += 1;
  }
  return { applied, templateId };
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

    // Wave E2: apply per-shop product rules; `skip` short-circuits.
    const productRules = ctx.rules ?? [];
    if (productRules.length > 0) {
      const ruleData = payload.shopifyProduct ?? payload.odooTemplate ?? payload;
      const actions = evaluateRules(productRules, ruleData);
      if (actions.some((a) => a.type === "skip")) {
        return { ok: true, entityType: "product", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "rule: skip" };
      }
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

    const writeResult = await applyProductWrites(ctx, payload, planned, settings.syncImages);
    return withOwnershipHash(
      {
        ok: true,
        entityType: "product",
        dryRun: false,
        writesPlanned: planned,
        writesApplied: writeResult.applied,
        ...(writeResult.odooId ? { odooId: writeResult.odooId, odooModel: writeResult.odooModel } : {}),
      },
      ownershipHash,
    );
  },
};