# Compliance map

Each requirement points to where it is implemented and how it is checked. **This is an
engineering mapping, not legal advice.** Every row is marked *von Fachanwalt zu bestätigen*:
a specialist lawyer (e-commerce, competition and data-protection law) must confirm it before
go-live.

The pharmacy sections of this map — licence and pharmacy law, prescription handling, health
data under Article 9, health content and the interaction check — were retired with the
features they described (D38 to D43). They are not listed as "done": they no longer exist.
What remains below applies to any German online shop.

Test references: `core.test` = [packages/core/test/core.test.ts](packages/core/test/core.test.ts),
e2e files in [e2e/](e2e/).

## Consumer and competition law

| Requirement | Implementation | Check | Status |
| --- | --- | --- | --- |
| Button "Zahlungspflichtig bestellen" (§ 312j BGB) | [Checkout.tsx](apps/care/src/components/Checkout.tsx) | e2e checkout | von Fachanwalt zu bestätigen |
| Withdrawal button without login, confirmation with date/time (§ 356a BGB) | [vertrag-widerrufen](apps/care/src/app/(site)/vertrag-widerrufen), [Withdrawal.tsx](apps/care/src/components/Withdrawal.tsx) | e2e | von Fachanwalt zu bestätigen |
| Widerrufsbelehrung, AGB, Versand/Zahlung | legal pages in apps/shop (drafts marked for review) | route crawl | von Fachanwalt zu bestätigen |
| Unit prices (PAngV § 4), reference price labelled UVP with its definition, 30-day lowest price on reductions | `formatUnitPrice`, `lowestPriceLast30Days` ([pricing.ts](packages/core/src/pricing.ts)), footnotes in the footer | core.test | von Fachanwalt zu bestätigen |
| Total price, shipping cost and delivery time before the order button | [Checkout.tsx](apps/care/src/components/Checkout.tsx), [versand-zahlung](apps/shop/src/app/versand-zahlung/page.tsx) | manual | von Fachanwalt zu bestätigen |
| No fake reviews; reviews only after moderation; "verifizierter Kauf" only when true (UWG § 5b) | Seed contains none; moderation in the back office; the flag is set from the order, never by hand | manual | von Fachanwalt zu bestätigen |
| Sponsored content labelled "Anzeige" | Hero slides with `sponsored` flag | manual | von Fachanwalt zu bestätigen |
| No invented seals, certifications or authorisations | Seals table: only `verified` entries are shown and the seed contains none; every operator value left at TODO is rendered as a visible placeholder, never guessed | manual | von Fachanwalt zu bestätigen |
| Battery/WEEE disposal information | [batterie-entsorgung](apps/shop/src/app/batterie-entsorgung/page.tsx) | route crawl | von Fachanwalt zu bestätigen |
| Product safety: incident records and recall with customer notification (GPSR) | [/team/sicherheit](apps/care/src/app/team/(intern)/sicherheit/page.tsx), `startRecall` | manual | von Fachanwalt zu bestätigen |

## Data protection (DSGVO, TTDSG/TDDDG)

| Requirement | Implementation | Check | Status |
| --- | --- | --- | --- |
| Account and order data separated from the catalogue, field encryption, access audit | apps/care with its own database, `encrypt`/`decrypt` ([crypto.ts](apps/care/src/server/crypto.ts)), `audit_log` | e2e `privacy.spec` | von Fachanwalt zu bestätigen |
| No order contents in URLs, logs, e-mails or analytics | Search-as-you-type uses POST; order e-mails name no article | e2e `privacy.spec` | von Fachanwalt zu bestätigen |
| Consent banner with equal choices; nothing non-essential before consent; no third party on pages with personal data | [Consent.tsx](packages/ui/src/Consent.tsx), `isSensitiveRoute` ([sensitive-routes.ts](packages/core/src/sensitive-routes.ts)) | e2e `privacy.spec` | von Fachanwalt zu bestätigen |
| Catalogue images are proxied through our own origin, never loaded from a third party by the visitor | `/api/catalog/bild` (D36) | e2e `privacy.spec` | von Fachanwalt zu bestätigen |
| Access control: customers only see their own data | `getOrderForCustomer` (404 otherwise) | e2e `privacy.spec` | von Fachanwalt zu bestätigen |
| Data export and deletion request | account → Datenschutz, [export API](apps/care/src/app/api/care/account/export/route.ts) | manual | von Fachanwalt zu bestätigen |
| Newsletter double opt-in | [newsletter API](apps/shop/src/app/api/newsletter/route.ts) | manual | von Fachanwalt zu bestätigen |

## Accessibility (BFSG, EN 301 549, WCAG 2.2 AA)

| Requirement | Implementation | Check | Status |
| --- | --- | --- | --- |
| WCAG 2.2 AA on main templates | DESIGN.md rules, semantic components | e2e `a11y.spec` (axe, serious/critical) | von Fachanwalt zu bestätigen |
| Accessibility statement with feedback channel | [barrierefreiheit](apps/shop/src/app/barrierefreiheit/page.tsx) | route crawl | von Fachanwalt zu bestätigen |

## Content

| Requirement | Implementation | Check | Status |
| --- | --- | --- | --- |
| Articles only published after a named editorial review, with sources and review dates | `assertPublishable` ([content.ts](apps/shop/src/server/content.ts)), admin API | core.test | von Fachanwalt zu bestätigen |
| Assistant answers from this site's own pages only, never invents, disclosed as automated | [assistant.ts](apps/shop/src/server/assistant.ts) | manual | von Fachanwalt zu bestätigen |
