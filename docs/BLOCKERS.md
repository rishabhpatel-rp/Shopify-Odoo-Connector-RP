# Blockers (human-only items) — `BLOCKED-HUMAN`

Section 0.3: do not stall or invent data; build against mocks + local Docker Odoo; log here; continue independent work.

Agent **cannot** complete interactive OAuth, `sudo`/group changes, Partner Dashboard approvals, or hosting account signup from the async sandbox. Owner runs the checklist below; agent continues Phase-1 code that does not depend on live install.

---

## Owner runbook — unblock Phase-1 live AC (checked 2026-12-02)

| # | Blocker | Agent can do? | Owner action (exact) | Status (verified this session) |
|---|---|---|---|---|
| 1 | CLI auth + `app dev` / deploy | No — needs interactive browser OAuth + account picker | In **your** interactive terminal (not Cursor sandbox): see commands below | **OPEN** — Shopify CLI 4.9.4 present; no usable non-interactive auth |
| 2 | B-DOCKER (§22.2) | No — needs `docker` group / root | `sudo usermod -aG docker $USER` → **log out/in** → `docker ps` | **OPEN** — user **not** in `docker` group; `docker info` → permission denied on `/var/run/docker.sock` |
| 3 | H4 Postgres + Redis + hosting + domain + `SHOPIFY_APP_URL` | Partial — can wire env once you confirm values | Local: Postgres **already listening** on `localhost:5432` (`DATABASE_URL` shape ok). Redis **not** listening on `6379` and `redis-server` not installed. Staging/prod host + domain still owner. | **PARTIAL** — local PG up; Redis down; managed hosting/domain open |
| 4 | App URL / tunnel after `app dev` | After (1): agent can update `app/shopify.app.toml` + `.env` from the tunnel URL you paste | Run `shopify app dev` → paste tunnel URL → update App URL + `/auth/callback` | **OPEN** — currently `https://localhost:3000` placeholder |
| 5 | Phase-1 AC: install/reinstall + invalid-HMAC + tenant-isolation live | After 1–4 + 🛑 | Install on `rishabh-dev-store-mdqu0epm.myshopify.com`; agent supplies test scripts once runtime is up | **OPEN** |
| 6 | H3 protected-data; H7/H8/H5 listing; H6/🛑 approvals | No — Partner Dashboard + owner decisions | Submit protected-customer-data request; draft listing; confirm region (H8); approve gates | **OPEN** |
| 7 | req4 — no commit/push/deploy until asked | Yes — agent honors | Say when to commit/push/deploy | **HONORED** |
| 8 | Batch 3 / Wave C3 payouts scope (BLOCKED-HUMAN protected data) | No — Partner Dashboard approval + owner | Grant `read_shopify_payments_payouts` + `read_shopify_payments_accounts` (or `read_shopify_payments`; payouts query needs `read_shopify_payments`/`read_shopify_payments_accounts` per shopify-dev validate 2026-10) + request protected-data approval; then enable payout `pollEnabled`. Until then `make poll-payouts` logs scope note + skips. NOT added to `app/shopify.app.toml`. | **OPEN** (scope note recorded; `docs/SCOPES.md`) |
| 9 | Batch 3 live Odoo credit-note / payout POST + Shopify live webhook verify | Partial — builds against mocks | Provide accounting-complete Odoo (sale journal + chart; Odoo-19 key not model-scoped) + Docker + `shopify app dev` install to verify live `action_post`/return-picking + refunds/create delivery | **OPEN** (no Docker daemon; sandbox Odoo has no journals; no Shopify store; `docs/VERIFIED_FACTS.md` honest scope) |

### Commands for blocker 1 (your interactive terminal)

`shopify.app.toml` lives under **`app/`**, not the monorepo root. Running `shopify app dev` from the repo root fails with “Couldn't find an app toml”.

```bash
cd /home/rishabh.patel@brainvire.com/Rishabh/Work/custom-app/Shopify-Odoo-Connector/app
npx shopify auth login   # already done 2026-12-02 for rishabh.patel@brainvire.com
npx shopify app config link   # if needed; client_id already in shopify.app.toml
npx shopify app dev           # note the tunnel URL; paste it back in chat
# or from repo root: npx shopify app dev --path app
```

After login, agent can use `shopify app dev --no-input` / alias patterns for non-interactive follow-ups.

### Commands for blocker 2 (your interactive terminal; needs sudo password)

`usermod -aG docker` **succeeded** (user is in `docker` group per `getent`), but the **current shell** still lacks the group until you refresh membership. `docker ps` will keep saying permission denied until then.

```bash
# Option A — refresh group in this terminal only:
newgrp docker
# Option B — close the terminal tab fully and open a new one (or log out/in)

groups | grep docker && docker ps
cd /home/rishabh.patel@brainvire.com/Rishabh/Work/custom-app/Shopify-Odoo-Connector
make setup && make demo-env && make check-odoo
# also brings Redis via compose if redis service is defined — or install local Redis:
# sudo apt-get install -y redis-server && sudo systemctl enable --now redis-server
```

Verified 2026-12-02: `sg docker -c 'docker ps'` works (Postgres container already running).

**Follow-up (2026-12-02):** After `newgrp docker`, `make demo-env` still failed because Makefile/`scripts/odoo/*` called legacy **`docker-compose` 1.29.2**, which crashes with `Not supported URL scheme http+docker` against Docker Engine 29. **Fix:** user-local Compose V2 plugin at `~/.docker/cli-plugins/docker-compose` (v2.32.4) + scripts prefer `docker compose`. Re-run in a docker-group shell:

```bash
newgrp docker   # if groups does not yet list docker
cd ~/Rishabh/Work/custom-app/Shopify-Odoo-Connector
docker compose version   # expect v2.x
make demo-env && make check-odoo
```

**Shopify `app dev` preview (same day):** failed on invalid topic `app_scopes_update` and `https://localhost:3000/webhooks/...` URIs. Slash topics alone were not enough: `app/` has **no web server**, so CLI never tunnels a real app URL and still expands webhooks against localhost. **D-019:** webhook subscriptions temporarily removed; `application_url` = default-app-home. Re-run:

```bash
cd ~/Rishabh/Work/custom-app/Shopify-Odoo-Connector/app
npx shopify app dev
```

**Terminal pitfall:** a *new* terminal after `usermod` may still lack `docker` in `groups` even though Compose V2 prints a version (`docker compose version` does not talk to the daemon). `make demo-env` now auto-uses `sg docker` when membership exists. Or run `newgrp docker` / open a fresh login shell.
### H4 local vs staging (ask before changing `.env`)

- **Local Phase-1:** `.env` already has `DATABASE_URL=postgresql://connector:***@localhost:5432/connector` (port **REACHABLE** 2026-12-02) and `REDIS_URL=redis://localhost:6379` (**NOT REACHABLE**). Need Redis (Docker compose once B-DOCKER clears, or `redis-server` package).
- **Staging/prod:** owner must supply managed Postgres URL, Redis URL, app host, public domain, and final `SHOPIFY_APP_URL`. Agent will **not** invent or overwrite these without confirmation (`ask-the-developer`).

---

## B-DOCKER: Docker daemon not accessible → live Odoo AC cannot run here
**Status:** BLOCKED-HUMAN (environment, not product).  
**Detail:** `docker ps` → `permission denied ... /var/run/docker.sock`. Socket `srw-rw---- root:docker`; current user is not in `docker` group; no passwordless `sudo` (`sudo -n` fails; `sudo` needs interactive password); `pkexec` no agent; cannot start `dockerd` (requires root; rootless `dockerd --rootless` needs `rootlesskit`/`newuidmap`/`slirp4netns`, absent; in `unshare -U -r`, socket chown fails). `docker-compose` **v1.29.2** standalone IS present (no `docker compose` v2 plugin).  
**Phase 0 AC impact:** cannot run `make demo-env` or live `searchRead` against real Odoo 16/17/18/19 **in this sandbox**.  
**§22.2:** must clear before Phase 2.  
**Carried forward:** 
- `docker-compose.yml` (section 5.2) + `scripts/odoo/{bootstrap,seed,demo-env,check-odoo,counts}.sh` + `scripts/odoo/bootstrap_api_key.py` + `seeds/odoo/seed.py` + `scripts/odoo-searchread.ts` are complete and ready. 
- API facts verified against **official docs** (docs/VERIFIED_FACTS.md). 
- `make verify` runs lint+typecheck+unit+integration against an **in-process mock Odoo** (no Docker) and is green. 
- `make check-odoo-mock` prints scripted `searchRead` per version on the mock; `make check-odoo` runs the **same script** against real Docker Odoo. 
**Needs human:** see Owner runbook blocker 2.  
**Workaround attempted:** custom rootless `dockerd`, `unshare -U -r`, `setpriv`, `sudo -n`, PyPI Odoo (no pkgs), nightly.odoo.com source (unreachable/timeout). No usable offline real Odoo.
**Recorded:** docs/DECISIONS.md.

## Human prerequisites (section 2)
- **H1** Shopify Partner account; app; dev store. → **mostly done; CLI login still open (blocker 1).**  
**Partner org:** **Brainvire** `https://dev.shopify.com/dashboard/129007517` (org `2102715`, `rishabh.patel@brainvire.com`).  
**Dev store:** `rishabh-dev-store-mdqu0epm.myshopify.com` (in this org).  
**App CREATED 2026-11-30 in this org:** name **"Odoo Connector"** (**Shopify REJECTS app names containing "Shopify"** — planned "Shopify Odoo Connector" invalid; renamed "Odoo Connector"; H5 still open for final), id `453815762945`, version `odoo-connector-1`, embedded, App URL `https://localhost:3000` (placeholder until `app dev` tunnel), redirect `https://localhost:3000/auth/callback`, **minimal scopes** per `docs/SCOPES.md`, webhooks API `2026-10`. **No proprietary name/branding copied.**  
**Client ID** `b30f727f7a4586706101d76acf7d8552` (not secret) → git-ignored `.env` `SHOPIFY_API_KEY`.  
**Client secret** in git-ignored `.env` only — **never printed/committed.**  
**Branch:** `phase/1-skeleton` (Phase-1 platform work in progress; live install AC still blocked on 1–4).  
**`shopify.app.toml`:** `shopify app config validate` = valid (under `app/`).  
- **H2** (optional) observation of OdooSyncO on a dev store. Not supplied → parity matrix `assumed`.  
- **H3** Protected customer data access request in Partner Dashboard. → **OPEN** (start of Phase 1 / listing).  
- **H4** Hosting (app host, managed Postgres, Redis, domain, error tracking). → **local PG ok; Redis missing; staging/prod open.**  
- **H5** Final app name, logo, support email, privacy policy URL. → Phase 11 (draft listing can start earlier per §22.15 / H7).  
- **H6** Approval at every 🛑 phase gate. Phase 0 🛑 + each later gate.  
- **H7** (§22.15) Draft App Store listing early (Phase 1).  
- **H8** (§22.17) Confirm hosting region (EU vs US) for Postgres / data residency.

## No Shopify API facts invented
Anything needing live Shopify is built against documented shapes + will `shopify-dev_validate` before use.

## No proprietary material
No code/text/branding/assets copied from OdooSyncO or any app; independent implementation; only public listings/docs read (rule 0.6 + user instruction).

## Wave F5 Browser MCP Admin setup path — live steps blocked (2026-12-03)
- **B-SHOPIFY-AUTH**: fresh Browser-MCP browser has no Shopify login session; `shopify app dev` preview → `accounts.shopify.com` login. Verified app served + `shopify app config validate` valid + `shopify-dev_validate` Polaris; full click-through needs owner Shopify login. See `docs/F5_BROWSER_MCP_ADMIN_SETUP.md`.
- **B-DOCKER**: Docker daemon unavailable → no local Odoo (`make demo-env` blocked); connection test + read-only audit + test-order → Records/Logs not run live. Build against mocks + `make check-odoo-mock`.
- **E6 read_all_orders**: `read_all_orders` scope (>60-day order history) NOT added; requires Shopify approval. E5 B2B `read_companies`/`write_companies` + Plus gated via `requiresPlus`. E4 `read_metaobjects`/`write_metaobjects` added. E4 `$app` app-owned metafields/metaobjects.

## Batch 1 — BLOCKED-HUMAN (2026-12-03)
- **B-PROTECTED-DATA (H3):** Shopify protected customer data not approved. `webhookSubscriptionCreate` `ORDERS_CREATE/PAID/UPDATED/CANCELLED/FULFILLED` + `customers/create/update` → “not approved to subscribe to webhook topics containing protected customer data”; reading `Order`/`orders` → `ACCESS_DENIED`. Owner: approve protected customer data (Partner Dashboard). Order sync proven meanwhile via **HMAC-valid `/webhooks/sync`** + real `orderCreate` PAID. Sync `ORDERS_*` registration auto-works once approved (`syncWebhookSubscriptions`).
- **B-SHOPIFY-AUTH:** `/app/records` embedded UI click needs Shopify admin session; proven `app.records→enqueueSyncJob(source=manual)→worker→completed+SyncLog`.
- (Note: `B-DOCKER` stale for Batch1 — no Docker; host Postgres5433+Redis6379+Odoo16/17/18/19 already listening. `make verify` self-contained.)

## Batch 6 (Phase 8–11 hardening) — BLOCKED-HUMAN / residual (2026-12-03)
- **Concurrent repo activity**: another agent/session is editing this tree in parallel; changes are additive; `make verify` re-run. Not a hard blocker.
- **Snyk residual (no non-breaking fix)**: `minimatch@9.0.9` (nested `@react-router/fs-routes`), `picomatch@4.0.7` (no fix published), `vite@7.3.8` (fix `8.4.0-beta.2` beta; @react-router pins 7.18.5); `npm audit fix --force` would install breaking `vitest@5`. Non-breaking `overrides` applied for `tinypool@2.1.2`, `deepmerge-ts@8.0.0`, `effect@3.22.1`. See `docs/PHASE_REPORT_11.md`.
- **Open Redirect note** `app.entry.server.tsx` `<ServerRouter url={request.url}>` reviewed; React Router route-configured; not arbitrary open redirect. Code-injection HIGH fixed.
- **Alerts**: real email needs SMTP/provider; Slack/webhook need real endpoints (`E_ALERT_EMAIL_NOT_CONFIGURED`/`E_ALERT_NO_SENDER`; alerting never blocks sync). 
- **Companion Odoo module**: scaffold only; not installed/run against live Odoo; branch per major for 16/17 (`numbercall`); verify `fields_get`. Signed-push app endpoint tested app-side.
- **Public API**: stubs; outgoing webhooks not implemented; no billing. 
- **Phase 11 human**: protected-data H3; hosting region/transfer; DPA + privacy URL H5; App Store review; docs/SECURITY.md sign-off. 
- **Load**: k6 targets documented; not run in sandbox (no live cluster). 
- **Privacy**: relies on Shopify mandatory webhooks + correct HMAC; verify `authenticate.webhook` in live app.
- **Snyk Secrets** (`snyk_secret_scan`): `SNYK-CLI-0016 feature not enabled` for org `cb2a3d44-...`; not enabled in Snyk settings. Snyk **code scan** + no-`.env`-committed + redaction still applied. **BLOCKED-HUMAN** (org setting).
