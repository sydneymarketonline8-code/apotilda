# Deployment

Two containers, two databases, one public origin.

```
                 ┌───────────────── reverse proxy / CDN (TLS, HSTS, WAF) ─────────────────┐
  customers ───► │  /kasse /konto /rezepte /team /vertrag-widerrufen /anmelden            │──► care  (health data)
                 │  /registrieren /verifizieren /pharmazeutische-beratung /api/care /_care │       │
                 │  everything else                                                       │──► shop  │
                 └────────────────────────────────────────────────────────────────────────┘       │
                        shop ◄── internal token (catalogue, CMS) ── care                           │
                        shop-db (catalogue, content)            care-db + file store (encrypted) ◄─┘
```

The path list is `CARE_PREFIXES` in [packages/core/src/zones.ts](packages/core/src/zones.ts). In
development the shop performs this routing itself (Next.js rewrites); in production let
the reverse proxy do it so the shop never sees care traffic.

## Current deployment (test environment, placeholder assortment)

A handover build for the developer: everything is exercisable, nothing is claimed. The shop
is a **general retail store** (D38 to D44): it holds no medicines, takes no prescriptions and
makes no licence claim. The store name, the category names and the operator details in
`.env` are still placeholders — see [GO-LIVE.md](GO-LIVE.md).

| | |
| --- | --- |
| Catalogue (`shop`) | Vercel project `apotilda`, functions pinned to `fra1`, https://apotilda.vercel.app |
| Catalogue database | Railway project `apotilda`, Postgres 18 service `Postgres`, **EU West** (europe-west4), public TCP proxy |
| `care` (health data) | Railway service `care`, built from source, https://care-production-0c8556ee.up.railway.app — reached by customers only through the shop origin |
| care database | Railway Postgres service `Postgres-rbis`, **EU West**, reached by `care` over Railway's private network (`CARE_DATABASE_URL` is a service reference) |

Both apps run with `NODE_ENV=production` and `ALLOW_MOCK_PROVIDERS=true`, so the labelled
mocks (payment, shipping, e-mail) serve traffic (D37/D38). The footer lists every simulated
system and the placeholder-assortment notice is on every page. The licence gate, the
"Testbetrieb" banner and the blanket `noindex` are gone with the pharmacy model, so **the
deployment is behind the access gate** (D56): `SITE_PASSWORD` is set on both services, so
every request is answered with an HTTP Basic challenge until the password is given,
`robots.txt` disallows everything and every page carries `noindex`. Clearing the variable
on both services — and only that — makes the site public again.

## Automatic deployment from GitHub

Both services deploy themselves from <https://github.com/sydneymarketonline8-code/apotilda>:
a push to `main` builds the shop on Vercel and `care` on Railway (D54). A push to any other
branch builds a Vercel preview and leaves `care` alone — the live site keeps the `main` build.

| | |
| --- | --- |
| Connect | `vercel git connect <repo-url>`, `railway service source connect --repo <owner/repo> --branch main --service care` |
| Disconnect | `vercel git disconnect`, `railway service source disconnect --service care` |
| Watch a build | `vercel inspect <url>`, `railway logs --service care --build` |

The manual commands still work and still deploy the **working tree**, not the last commit:
`vercel deploy --prod` and `railway up --service care --ci`. Use them for a hotfix from a
machine whose work is not yet pushed; otherwise prefer a push, so what is live is a commit
somebody can look up.

Neither platform reads the repository for its configuration: environment variables, regions,
domains and the `RAILPACK_*`/`NIXPACKS_*` build commands stay in the two dashboards, so a
pull request can change the code but not the secrets.

**Deploying a change touches both apps.** They share `packages/core`, so a change there is
only live once the shop is deployed to Vercel *and* `care` to Railway; a mismatch shows up as
checkout rejecting a cart the catalogue accepted. Apply database migrations before deploying
the code that needs them, and expect the live site to be broken in between — the old build
queries columns the migration has already removed.

Build settings live in [vercel.json](vercel.json) (workspace install at the repo root,
`npm run build -w @app/shop`, output `apps/shop/.next`); [.vercelignore](.vercelignore) and
[.railwayignore](.railwayignore) keep `.env`, `.data/` and the tests out of the uploads.
`care` is built by Railway from source with `RAILPACK_*`/`NIXPACKS_*` build commands rather
than [deploy/Dockerfile](deploy/Dockerfile): Railway's config-as-code (`railway.json`) expired
on 2026-12-01, and the replacement would have taken ownership of the project's services.

Both databases were migrated and seeded by running `npm run db:setup` locally against
`SHOP_DATABASE_URL` / `CARE_DATABASE_URL`, where `NODE_ENV` is development — the care seed
refuses to run in production, and neither seed may ever run against live data. The care
database has a TCP proxy open for exactly that purpose; delete it when it is not in use
(`railway tcp-proxy delete --service Postgres-rbis`).

The demo staff accounts from [apps/care/scripts/dev-accounts.ts](apps/care/scripts/dev-accounts.ts)
exist in the care database. `admin@team.example.test`, `inhalte@team.example.test` and the
pharmacist accounts hold `products.edit`, so they can reach the CSV upload at
`/team/produkte` (D33).

## Hosting requirements for `care` (health data)

`care`, its database, its file store and its backups process health data of insured
persons. They must run in an environment that meets **§ 393 SGB V** (cloud use in health
care): processing in Germany, the EU/EEA or an adequate country, a current **BSI C5 Type 2
attestation** of the provider (with the customer-side criteria implemented by you), and
a data-processing agreement (Art. 28 DSGVO). The container image is vendor-neutral
(`deploy/Dockerfile`, Node 24 Alpine, non-root, no provider SDKs), so any C5-attested
platform that runs OCI containers and managed PostgreSQL 15+ works.

`shop` holds no health data (cart cookie contains ids and quantities only; interaction
check and assistant are stateless) and may run on a standard platform/CDN. Keep it in the
EU anyway to simplify the data-protection documentation.

## Build and run

```powershell
docker build -f deploy/Dockerfile --build-arg APP=shop -t pharmacy-shop .
```

```powershell
docker build -f deploy/Dockerfile --build-arg APP=care -t pharmacy-care .
```

Both apps build with `output: "standalone"`
). `docker-compose.yml` shows the topology with two Postgres
instances for a production-like local check.

**The images will not serve traffic yet:** the bundled mocks throw when
`NODE_ENV=production`. Implement and register the real providers first (see GO-LIVE.md).

### Build-time variables

`DOMAIN` (and `CARE_URL`/`SHOP_URL`, if used instead) must be present when **care is
built**, not only when it runs: they become `experimental.serverActions.allowedOrigins`,
which is baked into the build output. The care app runs behind the shop as a reverse
proxy, so every Server Action arrives with the proxy's host in `x-forwarded-host` and the
public site in `origin`; Next.js aborts that mismatch as a forged cross-site request
unless the public host is in that list. Build care without `DOMAIN` and **every form that
posts to a Server Action answers 500** — the back-office product and CMS forms, the CSV
import, the account-deletion request — while the pages themselves render normally (D50).
Check a deployment with one back-office save before handing it over; the e2e suite cannot
catch this, because it runs against the development servers where the host matches.

## Database migrations

Migrations are SQL files in `apps/*/drizzle` (generated by drizzle-kit plus two hand-written
ones: search setup and the append-only audit trigger). Apply them with a release job that
has DDL rights; the application role should only have DML rights, and **no** `UPDATE`,
`DELETE` or `TRUNCATE` on `audit_log`. Never run the demo seed (`scripts/setup-db.ts`
refuses with `NODE_ENV=production`).

## Configuration and secrets

All values from [.env.example](.env.example) come from environment variables / the
platform's secret store — never from files in the image.

| Secret | Purpose | Rotation |
| --- | --- | --- |
| `FIELD_ENCRYPTION_KEY` | AES-256-GCM field encryption in care | Re-encrypt job required; keep old key for reading during rotation |
| `CART_SECRET` | HMAC of the cart cookie (shop **and** care) | Any time (carts are reset) |
| `INTERNAL_API_TOKEN` | care → shop internal API | Any time, both apps together |

`SIGNED_URL_KEY` and `RX_PRIVATE_KEY_PEM` are gone: they signed private prescription
documents and decrypted E-Rezept tokens, and both features were removed (D42). They were
deleted from the Railway service as well, so no unused secret is left behind.

Use a KMS/HSM for `FIELD_ENCRYPTION_KEY` where the platform offers one.

## Operations

- **Logs:** strip query strings and request bodies at the proxy (search terms, tokens);
  never log `/api/care/*` bodies. Application logs contain ids, not health data.
- **Rate limiting:** the built-in limiter is per process. With more than one instance use
  a shared store (Redis) or the proxy/WAF.
- **Backups:** care database and file store encrypted, in the same jurisdiction, restore
  tested quarterly; retention per pharmacy documentation duties (owner to define).
- **Monitoring:** alert on `order.dispatch.blocked`, `staff.login.failed` bursts,
  `staff.reauth.failed`, and on a broken audit hash chain (`/team/audit`).
- **Headers:** CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` are set by both apps ([security-headers.ts](packages/core/src/security-headers.ts));
  care additionally sends `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
