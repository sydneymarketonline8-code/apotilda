# Design

An original visual identity. It deliberately avoids the conventions that would make it look
like an existing pharmacy brand: no green cross, no red or green "A", no copied colours,
icons, images or banner layouts. Tokens live in [packages/ui/src/styles.css](packages/ui/src/styles.css)
as CSS variables (`@theme`), so a real brand can replace them in one place.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `primary-700` | `#2d3b93` (indigo) | Brand, primary buttons, links |
| `primary-800/900` | `#232e78` / `#1a2259` | Header, hover, back office bar |
| `primary-50/100` | `#eef0fa` / `#dde2f5` | Quiet surfaces, selected states |
| `accent-600` | `#c2410c` (burnt orange) | **Only** calls to action ("In den Warenkorb", "Zahlungspflichtig bestellen") and price reductions |
| `ink` / `ink-muted` | near-black / dark grey | Body text, secondary text (both ≥ 4.5:1 on white) |
| `danger`, `warn`, `ok` | red / amber / green with tinted backgrounds | Errors, licence banner, confirmations — always with text, never colour alone |

Every text/background pair meets WCAG 2.2 AA (4.5:1 body, 3:1 large text and UI parts).

## Type

Atkinson Hyperlegible (self-hosted, no font CDN), 16 px minimum for body text and form
fields (prevents iOS zoom), line height 1.5, headings 1.25–2.25 rem. Prices use tabular
figures.

## Layout and components

- Max content width 80 rem, 16 px gutters on phones.
- Targets at least 44 × 44 px (buttons, filter chips, quantity, bottom bar).
- Mobile bottom bar: **Start, Suche, Rezept, Warenkorb, Konto**.
- Header: promo strip (pausable, `prefers-reduced-motion` respected), logo word mark,
  search combobox (ARIA 1.2), hotline, account, cart; desktop mega-menus as disclosure
  buttons, mobile drill-down in a `<dialog>`.
- Product cards: pack illustration (generic SVG by dosage form — no product photos exist),
  name, pack size, unit price, AVP/UVP with footnote, availability, add-to-cart.
- Price display: current price, struck-through reference price labelled AVP or UVP with
  footnote, PAngV unit price, lowest price of the last 30 days for reductions.
- Footer: support, newsletter (double opt-in), delivery/payment, trust area (EU logo only
  when the licence gate is open), link columns, permanent **Vertrag widerrufen**, legal text
  "Zu Risiken und Nebenwirkungen …", AVP/UVP definitions, numbered footnotes.
- Focus: 3 px indigo outline with offset on every interactive element; skip link.
- Forms: visible labels, required marker, hints linked with `aria-describedby`, error
  summary with `role="alert"` that receives focus.

## Voice

German, formal "Sie", plain language, short sentences. No fear-based or superlative
health claims (HWG), no "Wundermittel", no invented ratings or seals.
