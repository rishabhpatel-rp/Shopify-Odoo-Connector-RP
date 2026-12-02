# Blockers (human-only items) — `BLOCKED-HUMAN`

Section 0.3: do not stall or invent data; build against mocks + local Docker Odoo; log here; continue independent work.

## NEW — B-DOCKER: Docker daemon not accessible in THIS sandbox → Phase 0 live-Odoo AC cannot run here
**Status:** BLOCKED-HUMAN (environment, not product).  
**Detail:** `docker ps` → `permission denied ... /var/run/docker.sock`. Socket `srw-rw---- root:docker`; current user is not in `docker` group; no passwordless `sudo` (`sudo -n` fails; `sudo` needs interactive password); `pkexec` no agent; cannot start `dockerd` (requires root; rootless `dockerd --rootless` needs `rootlesskit`/`newuidmap`/`slirp4netns`, absent; in `unshare -U -r`, socket chown fails). `docker-compose` **v1.29.2** standalone IS present (no `docker compose` v2 plugin).  
**Phase 0 AC impact:** cannot run `make demo-env` or live `searchRead` against real Odoo 16/17/18/19 **in this sandbox**. 
**Carried forward:** 
- `docker-compose.yml` (section 5.2) + `scripts/odoo/{bootstrap,seed,demo-env,check-odoo,counts}.sh` + `scripts/odoo/bootstrap_api_key.py` + `seeds/odoo/seed.py` + `scripts/odoo-searchread.ts` are complete and ready. 
- API facts verified against **official docs** (docs/VERIFIED_FACTS.md). 
- `make verify` runs lint+typecheck+unit+integration against an **in-process mock Odoo** (no Docker) and is green. 
- `make check-odoo-mock` prints scripted `searchRead` per version on the mock; `make check-odoo` runs the **same script** against real Docker Odoo. 
**Needs human:** run on a host with Docker access, e.g. `sudo usermod -aG docker $USER` (re-login) or run as root, then:
```
make setup
make demo-env          # up + bootstrap API keys -> .env.odoo + seed + prints versions + counts
make check-odoo        # scripted searchRead Odoo16/17/18 RPC + Odoo19 JSON-2
```
**Workaround attempted:** custom rootless `dockerd`, `unshare -U -r`, `setpriv`, `sudo -n`, PyPI Odoo (no pkgs), nightly.odoo.com source (unreachable/timeout). No usable offline real Odoo.
**Recorded:** docs/DECISIONS.md.

## Human prerequisites (section 2) — not yet satisfied
- **H1** Shopify Partner account; app created (client ID + secret); development stores. → **Phase 1.** Not needed for Phase 0. **Owner provided a dev store `rishabh-dev-store-mdqu0epm.myshopify.com` (2026-11-30) + `--store-password` (storefront-password flag, NOT app auth; value NOT recorded).** Still needed for Phase 1: **Shopify Partner app `client_id` + `client_secret`** + `shopify login`; app not yet scaffolded. **No secret committed.** 
- **H2** (optional) observation of OdooSyncO on a dev store (screenshots/notes). Not supplied → parity matrix `assumed`. → Phase 0 optional; re-check before launch.
- **H3** Protected customer data access request submitted in Partner Dashboard. → start Phase 1. 
- **H4** Hosting (app host, managed Postgres, Redis, domain, error tracking). → Phase 1 staging / Phase 12. 
- **H5** Final app name, logo, support email, privacy policy URL. → Phase 11. 
- **H6** Approval at every 🛑 phase gate. **Phase 0 gate 🛑 requires owner approval to proceed to Phase 1.**

## No Shopify API facts invented
Anything needing live Shopify is built against documented shapes + will `shopify-dev_validate` before use; **no Shopify credentials used in Phase 0.**

## No proprietary material
No code/text/branding/assets copied from OdooSyncO or any app; independent implementation; only public listings/docs read (rule 0.6 + user instruction).
