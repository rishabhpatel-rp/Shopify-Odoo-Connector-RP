# Demo: Odoo ↔ Shopify (user requirement 2)

You don't need to know Odoo. This shows **Odoo data connected with Shopify** + **what shows in Shopify**. 

## What you get
- A **local Odoo 16/17/18/19** (Docker) with **seed data**: products w/ variants + image, warehouses, taxes, fiscal positions, pricelists, currencies, carriers, lots + expiry, customers, sample order + invoice. `docs/VERIFIED_FACTS.md`. 
- The connector reads Odoo via my `odoo-client` (JSON-2/JSON-RPC/XML-RPC) and produces **Shopify-ready payloads**; in the real app these are applied to your **Shopify** store and linked (`EntityLink`). 

## Honest status in THIS sandbox
- **No Docker daemon** here → can't run real Odoo 16–19 (`docs/BLOCKERS.md` B-DOCKER). 
- **No Shopify dev-store credentials** here → can't apply to a real Shopify (`docs/BLOCKERS.md` H1). 
- So `make demo` uses an **in-process mock Odoo + mock Shopify sink**, **clearly labeled**, using my real `odoo-client` + my real `@shopify-odoo/sync` mapping. **No invented data; real shapes.** 

## `make demo` (no Docker/Shopify needed)
```
make demo
```
Output (see `docs/PHASE_REPORT_0.md` style + run): 
1. Odoo connection (version/adapter) 
2. Odoo seed records read via `search_read` (product.template, stock.quant, res.partner, sale.order, sale.order.line) 
3. **Mapped to Shopify** — what shows in Shopify: **Products** (title/SKU/price/status/variants), **inventory levels** per location, **customers**, **orders** (+ O14 reverse writeback), 
4. Loop prevention/linkage. 

## Real end-to-end (Docker host + Shopify store)
```
# 1. Docker Odoo 16-19 + seed
sudo usermod -aG docker $USER   # re-login; or run on Docker host
make setup
make demo-env                   # up odoo16/17/18/19 + app-db + redis; init; seed; .env.odoo; prints versions + counts
make check-odoo                 # scripted searchRead per version
make demo                       # connector reads Odoo -> Shopify-ready
# 2. connect a Shopify DEVELOPMENT STORE (owner provides Partner app + client id/secret; protected-data approval for customers)
#    install app; enter Odoo URL/DB/user/API key; test connection; mappings; dry-run; enable.  (Phase 1/4/5)
```
**Full two-way sync** (write products/inventory to Shopify; orders Shopify→Odoo + invoice+payment; fulfillment Odoo→Shopify w/ tracking; refunds→credit notes; etc.) = **Phase 4/5/6**. Phase 0 proves connectivity + mapping. 

## Where to see it in Shopify (real app; Phase 1+/12 §12 routes)
`/connection`, `/audit`, `/settings`, `/mappings`, `/matching`, `/records`, `/logs`, `/status`. Minimal Polaris; no design. Odoo-side data + Odoo itself remain your Odoo; this app only reads/writes via Odoo's API with your API key (stored encrypted; never logged). 
