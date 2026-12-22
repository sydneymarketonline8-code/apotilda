# Apotilda.de (Online-Apotheke)

German online pharmacy: catalogue, search, cart and content (`apps/shop`) and a separate
health-data application for accounts, checkout, prescriptions, pharmacist chat, medication
data and the back office (`apps/care`). Customer-facing text is German (formal "Sie").
The site name comes from `BRAND_NAME` / `DOMAIN` in `.env` — nothing is hardcoded.

> **Status: test operation.** The owner's licence data (section 1 of the brief) is not
> filled in, so medicine sales are switched off on the server ("Testbetrieb – keine
> Bestellung möglich"), every page is `noindex`, and all external services are labelled
> mocks that refuse to start in production. See [GO-LIVE.md](GO-LIVE.md).

> **Assortment and orders.** One product category only: *Arzneimittel & Gesundheit*
> (D34). Every article is a placeholder — fictional names, invented ingredients, no real
> PZNs (D35). Checkout takes **no online payment**: the customer finishes checkout and
> sends the order summary to the pharmacy over WhatsApp, and the order is binding only
> with that message (`CHECKOUT_MODE=whatsapp`, `WHATSAPP_NUMBER`; D32).

## Setup (Node 22+)

```powershell
npm install
npm run setup
npm run dev
```

Then open http://localhost:3100. The shop proxies the care paths (`/kasse`, `/konto`,
`/rezepte`, `/team`, …) so the whole site runs on one origin. The first request to each
page compiles it and can take 10–60 s in development.

Optional configuration: copy `.env.example` to `.env` (read by `npm run dev`, `npm start`
and `npm run setup`). Without it the defaults apply (all owner data "TODO").

## Demo accounts (local demo database only)

Created by `npm run setup`; listed with their passwords in
[apps/care/scripts/dev-accounts.ts](apps/care/scripts/dev-accounts.ts). Staff sign in at
`/team/anmelden` with the password alone — it is also the identifier, so each staff password
must stay unique. Customer A and B sign in at `/anmelden` with e-mail and password. Outgoing
e-mails (verification, receipts) appear in the development mailbox at `/dev/postfach`.

**These passwords are public — they are in this repository.** A deployed site must not have
them: real accounts are created with the account script, which generates the password
itself and stores only its scrypt hash.

```powershell
npm run staff -w @app/care -- list                                        # who can sign in
npm run staff -w @app/care -- add --email a@b.c --name "Name" --roles ADMIN
npm run staff -w @app/care -- password --email a@b.c                      # new password, ends the sessions
npm run staff -w @app/care -- deactivate --email a@b.c
npm run staff -w @app/care -- delete --email a@b.c
npm run staff -w @app/care -- purge-demo                                  # removes every @team.example.test account
```

It acts on whatever `CARE_DATABASE_URL` points at and prints that host first, so run
`list` before anything else. It refuses any change that would leave no active ADMIN, and
roles are `ADMIN`, `PHARMACIST`, `PTA`, `LOGISTICS`, `CONTENT`, `SUPPORT` (D51).

## Share a temporary link

```powershell
npm run share
```

The default client is **localhost.run**, reached with the `ssh` that the operating system
already ships: nothing to download and no account. `--cloudflared` or `--localtunnel` pick
the others; cloudflared gives a tidier hostname but downloads a binary from GitHub on first
run, and localtunnel needs its own control server — networks that block either are why
there are three.

Both apps are started twice on purpose: a tunnel hands out its hostname only once something
answers on the port, while the apps need that hostname at startup for canonical links,
cookies and the Server Action origin check (D50). So the script starts them, opens the
tunnel, then restarts them on the hostname the visitor will use.

Free tunnels are slow. Pages compile on first request in development and the free tier
throttles on top of that, so the first view of a page can take a minute; afterwards it is
quick. For anything you actually want to show off, build first (`npm run build`, then
`npm start` in another terminal) and point the tunnel at that instead.

Opens a Cloudflare quick tunnel to the apps on this machine and prints a public
`https://….trycloudflare.com` address, with both apps started on that hostname so links,
cookies and the Server Action origin check match what a visitor sees. Nothing is deployed.
The link lives only as long as the command: Ctrl-C, a closed window, a lost network or the
laptop going to sleep all end it. Visitors reach the **local demo database**, so it shows
whatever this machine holds (D52).

## Product management

`/team/produkte` is where the catalogue is maintained. Staff with the `products.edit` permission
(ADMIN, CONTENT, PHARMACIST) can:

| What | How |
| --- | --- |
| **Add a product** | *Add a product* opens the form: name, article number, description, price, category, brand and up to three photos. Saving puts it in the shop at once (D49). A new product starts with 100 in stock |
| **Edit a product** | *Edit all details* under each article in the list. The article number is read-only, so an edit always updates that product and never creates a second one (D49) |
| **Quick price and stock** | The short form on each row of the list, for the two fields that change most often. **Stock lives here only** — the details form does not ask for it, and never overwrites it (D55) |
| **Delete a product** | *Delete this product …* shows what would go with it — reviews, questions, price-history entries, guide links — and only then deletes. Past orders keep their own copy of the name and price (D49) |
| **Search** | The search box matches the product name or the article number |

### Product images

Up to **three photos per product** (D55). The first is the one shown in listings and
search results; the others appear as a gallery on the product page. Each slot takes a
file or a link, and both are previewed before saving:

| Where it comes from | What happens |
| --- | --- |
| **A file on this computer** | Choose it with the file picker. The shop checks the file's own bytes (not what the browser calls it), accepts JPEG, PNG, WebP, AVIF and GIF up to 4 MB, re-encodes it to WebP at most 1600 px on the long edge — which drops the camera metadata, GPS included — and stores it in the catalogue, served from our own address at `/api/catalog/bild/<hash>` (D53) |
| **A link to an image** | Paste a direct https link. The browser never contacts that host: the storefront loads it through our image proxy, which only fetches from the hosts in `IMAGE_CDN_HOSTS` (D36). A host outside that list is saved with a warning, and the picture stays blank until the host is added |

In a slot that has both, the uploaded file wins. Uploading the same picture twice stores it
once, and deleting a product removes any stored picture nothing else points at.
Every create, edit and delete is written to the audit trail.

### Bulk product import (CSV)

`/team/produkte` also has two uploads:

| Upload | What it does |
| --- | --- |
| **Create products (CSV upload)** | Creates new articles. Upload → preview → confirm, at most 1000 rows per file (D33) |
| **CSV import (prices and stock)** | Updates price and stock of existing articles, header `id;preis;bestand`, at most 5000 rows |

#### Columns of the creation upload

Header row required. Delimiter comma or semicolon (sniffed), RFC 4180 quoting, UTF-8.
Header names are matched case-insensitively against the aliases below, so a supplier
export rarely needs renaming. Unknown columns are ignored and listed as a note.

| Column (aliases) | Required | Format |
| --- | --- | --- |
| `name` (produktname, bezeichnung, product_name) | yes | 3–200 characters |
| `description` (beschreibung, text) | yes | 10–2000 characters |
| `price` (preis, price_eur, vk) | yes | euro amount, comma or dot: `4,99`, `1.234,50`; > 0,00 and ≤ 10.000,00 |
| `sku` (artikelnummer, artnr, id, pzn) | yes | 3–40 of `A–Z 0–9 . - _`; unique in the file and not yet in the catalogue (the import never overwrites) |
| `stock` (bestand, stock_quantity, menge) | yes | whole number ≥ 0, ≤ 100.000 |
| `category` (kategorie, category_slug) | yes | slug or name of an existing sub-category, e.g. `sortiment/pharma` or `Other products` |
| `image_url` (bild_url, image, bild) | no | full `https` URL of an image; empty gives the drawn placeholder |
| `pack_label` (packungsgroesse, packung) | no | e.g. `20 items`, `100 ml` (default `1 item`); the unit price is derived from it |
| `brand` (marke, hersteller) | no | text; an unknown brand is created |
| `max_order_quantity` (hoechstmenge) | no | 1–99 (default 5) |

Every invalid field is reported with its line and column, and that row is
skipped; the remaining valid rows can still be imported. A file over the row cap is
refused whole — nothing is written. The preview shows each product with its image (or
the placeholder, if the URL does not load) and warns when an image host is missing from
`IMAGE_CDN_HOSTS`, because the image proxy would refuse it. Download an example file at
`/team/produkte/vorlage`.

#### From disk, for very large files

To create products from a wide supplier export (any size, comma-separated with quoted
fields) without going through the browser, run the streaming importer:

```powershell
npm run products:import -w @app/shop -- --file <pfad.csv>            # dry run
npm run products:import -w @app/shop -- --file <pfad.csv> --write
```

Options: `--limit N`, `--stock N`, `--inactive`. Rows that cannot be mapped
are skipped and reported by reason. Imported products land on the placeholder brand and
category `sortiment/unzugeordnet`, with the cold-chain flag `false`; set the
category, the brand and the images per article afterwards. Stop the dev servers first: the local PGlite database takes one
writer at a time.

Catalogue photos are optional remote URLs, but the visitor's browser never contacts the
supplier: the server fetches the photo and serves it from our own origin
(`/api/catalog/bild`), because product pages of medicines are health pages where no
third-party request may happen (D25/D36). List the hosts the proxy may fetch from in
`IMAGE_CDN_HOSTS` (see [.env.example](.env.example)); anything else, any non-image
response, any SVG and anything over 5 MB is refused and the drawn placeholder package is
shown instead — in the shop and in the import preview alike.

## Order confirmation over WhatsApp

With `CHECKOUT_MODE=whatsapp` (the default) the checkout offers one payment method,
"Zahlung nach Bestätigung über WhatsApp", and no payment provider is involved at all.
After checkout the confirmation page shows the order and a button that opens WhatsApp
with a ready-made message: customer name, order number, every item with quantity and
price, total, delivery address and shipping method. The page states that the order is
binding only once that message has been sent; the customer can send it again later from
`/konto/bestellungen/<id>`. Set the pharmacy's number in `WHATSAPP_NUMBER` (any usual
notation, e.g. `+49 170 1234567`); while it is empty the page says the channel is not
configured instead of showing a dead button. Because nothing is captured, a staff member
books the incoming payment in the back office (`Freigegeben → Bezahlt`, audited).

`CHECKOUT_MODE=online` switches back to the payment methods of section 7 (mock PSP).

## Checks

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript strict for core, ui, shop, care |
| `npm run lint` | ESLint (Next + typescript-eslint + React Compiler rules) |
| `npm test` | Vitest unit tests for the business rules in `packages/core` |
| `npm run e2e` | Playwright against the dev servers (starts them if needed), incl. axe |

`npm run setup -- --reset` is not supported through the root script; to recreate the demo
data run `npm run db:setup -w @app/shop -- --reset` and `npm run db:setup -w @app/care -- --reset`
while the dev servers are stopped.

## Layout

```
packages/core   business rules (licence gate, pricing, dispatch, shipping, workflow, providers)
packages/ui     design tokens, header/footer/mega-menu/search/consent components
apps/shop       Next.js – catalogue, search, cart, content, health tools, legal pages
apps/care       Next.js – accounts, checkout, prescriptions, back office (/team), own DB
e2e             Playwright acceptance tests (section "done means")
deploy          container image (vendor-neutral)
```

Further documents: [DECISIONS.md](DECISIONS.md), [DESIGN.md](DESIGN.md),
[COMPLIANCE.md](COMPLIANCE.md), [DEPLOYMENT.md](DEPLOYMENT.md), [GO-LIVE.md](GO-LIVE.md).
