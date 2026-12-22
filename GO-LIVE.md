# Go-live checklist

Nothing below can be done by code alone. The pharmacy licence gate was removed with the
conversion to a general e-commerce store (D38), so nothing in the code now holds the shop
back: the items in section 4 are what stand between this build and real orders.

## 1. Operator data

- [x] **`BRAND_NAME`** – set to **Apotilda** (D47). It must be set in `.env`, on Vercel and on the Railway `care` service; regenerate the icon files with `npm run brand:assets` if it changes, because the favicon carries it as its accessible name.
- [ ] `COMPANY_NAME`, `MANAGING_DIRECTOR`, `ADDRESS`, `PHONE`, `EMAIL`, `COMMERCIAL_REGISTER`, `VAT_ID`, `DATA_PROTECTION_OFFICER` (`DOMAIN` is set)
- [ ] `WHATSAPP_NUMBER` – the number customers send their order confirmation to (D32); without it the button is hidden

## 2. Replace every mock (they refuse to start in production)

| Interface | Mock today | Needed |
| --- | --- | --- |
| `PaymentProvider` | `MockPaymentProvider`; not called at all while `CHECKOUT_MODE=whatsapp` (D32) | Only for `CHECKOUT_MODE=online`: PSP with authorise/capture (card, PayPal, Apple/Google Pay, Klarna, invoice, SEPA) |
| `ShippingProvider` | `MockShippingProvider` (SVG test label) | Carrier API incl. refrigerated service and Packstation |
| `EmailProvider` | outbox table + `/dev/postfach` | Transactional mail service (EU) |

The prescription gateway, interaction, medicine-data, telemedicine and malware-scanner
interfaces are gone with the features that used them (D39 to D42). `ErpProvider` is still
defined but wired to nothing; connect it when stock should come from a merchandise system.

## 3. Content and legal

- [ ] Lawyer confirms every row of [COMPLIANCE.md](COMPLIANCE.md) ("von Fachanwalt zu bestätigen")
- [ ] Impressum, AGB, Datenschutzerklärung, Widerrufsbelehrung, Barrierefreiheitserklärung finalised (remove draft notes)
- [ ] Market surveillance authority for accessibility named
- [ ] Ratgeber articles reviewed by a named editor (drafts never go live; the three placeholder articles are drafts and so absent from the sitemap)
- [x] **Real category names.** The six placeholders were replaced by the two the owner sells in: **Pharma** (`sortiment/pharma`) and **Other products** (`sortiment/sonstiges`), D55. Adding another later is a row in `categories`; renaming one is a `name` change, while changing a slug also changes every product URL under it
- [ ] Real product catalogue; remove the seven `DEMO-` placeholder articles and the `PLATZ-` import-test rows
- [ ] Remove the placeholder notice in the banner once the catalogue is real (`PLACEHOLDER_CATALOGUE_NOTICE` in packages/core/src/config.ts)
- [x] Decide whether the store stays indexable: it is **not public**. The access gate (`SITE_PASSWORD`, D56) is on, so the deployment answers only an HTTP Basic challenge, `robots.txt` disallows everything and every page is `noindex`. Opening the shop to the public means clearing that variable on Vercel and Railway — and means the assortment is then visible to anyone, with whatever licences and mandatory texts that assortment requires
- [ ] Coupons, campaigns and hero banners re-created for the real brand
- [ ] Regional public holidays for the shop's federal state added to the cold-chain calendar

## 4. Security and operations

- [ ] All secrets generated and stored in the platform secret store (DEPLOYMENT.md)
- [ ] AV contracts signed with every processor (hosting, mail, payment, carrier)
- [ ] Nonce-based CSP (remove `'unsafe-inline'` scripts)
- [ ] Shared rate-limit store if more than one instance
- [ ] Image hosts in `IMAGE_CDN_HOSTS` reviewed: the proxy fetches from them server-side (D36), so each entry is a host the shop trusts with its server traffic. Currently set to `images.unsplash.com`, `i.imgur.com`, `res.cloudinary.com` and `cdn.shopify.com` so that pasted product image URLs load (D49); add the host the shop actually uses and remove the rest
- [ ] Penetration test; dependency audit; backup restore test
- [x] Demo accounts removed from the live database and an administrator account created with a generated password (D51, 2026-12-21). Still to do: one account per person, and an account with the order-workflow roles (PHARMACIST / PTA / LOGISTICS / SUPPORT) before the first real order — ADMIN alone cannot move an order. Use `npm run staff -w @app/care`
- [ ] Staff passwords: each one long, random and **unique across the team** — with password-only login (D12a) a duplicate password makes a sign-in ambiguous and is refused, and the password alone grants back-office access
- [ ] `ALLOW_MOCK_PROVIDERS` removed from both services (D37/D38) — **it is now the only thing standing between this deployment and simulated payment, shipping and e-mail.** Removing it makes the mocks refuse to start, so the real adapters of section 2 must be in place first
- [ ] TCP proxy on the care database deleted (`railway tcp-proxy delete --service Postgres-rbis`): the account database needs no public endpoint once seeding is done
- [ ] Demo deployment retired or hardened: the Vercel project `apotilda` and the Railway Postgres (DEPLOYMENT.md) run with demo secrets and a placeholder catalogue
- [x] Catalogue database in an EU region — Railway Postgres runs in **EU West** (europe-west4, Amsterdam), moved 2026-12-19 with `railway scale eu-west=1 us-west=0`
- [ ] Database connection verifies the server certificate: the demo uses `sslmode=no-verify` because Railway's TCP proxy presents a self-signed chain (encrypted, but no proof of peer)
- [ ] `CART_SECRET` and `INTERNAL_API_TOKEN` rotated: the demo values were generated for the throwaway deployment
- [ ] Manual screen-reader test (NVDA/JAWS, VoiceOver) of the catalogue, cart and checkout

## 5. Verify after switching on

- [ ] Pages indexable, robots and every sitemap served — **only once the access gate is off** (last checked 2026-12-20, before the gate: 16 pages, 7 categories, 7 brands, 7 products)
- [ ] Test order end to end with a real payment provider and carrier (`CHECKOUT_MODE=online`)
- [ ] WhatsApp confirmation (`CHECKOUT_MODE=whatsapp`): the message arrives with the right items, quantities, total and delivery address, and the shop books the payment in the back office
- [ ] A cold-chain article refuses Packstation and every warm shipping method
- [ ] `npm run e2e` against the staging environment (with staging providers) is green
