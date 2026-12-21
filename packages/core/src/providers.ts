/**
 * Interfaces for every external system (section 2) and working local mocks.
 * Mocks are labelled (`isMock = true`, `label`) so the UI can show it, and
 * they refuse to construct with NODE_ENV=production unless `mocksAllowed` permits it.
 */

export class MockInProductionError extends Error {
  constructor(name: string) {
    super(`${name} is a development mock and must not run with NODE_ENV=production. Configure a real adapter (see GO-LIVE.md).`);
  }
}

/**
 * May the bundled mocks run? Always in development. With NODE_ENV=production only in a
 * deployment that declares itself a test with `ALLOW_MOCK_PROVIDERS=true` (D37, D38).
 *
 * The second condition this used to carry — that the pharmacy licence gate was still
 * shut — went with the gate itself (D38), so the flag is now the only thing standing
 * between a deployment and simulated payment, shipping and e-mail. Nothing in the code
 * can tell a staging store from a real one any more: GO-LIVE.md lists removing the flag
 * as the step that must happen before the shop takes a single real order.
 */
export function mocksAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV !== "production") return true;
  return env.ALLOW_MOCK_PROVIDERS === "true";
}

export function assertMockAllowed(name: string, env: Record<string, string | undefined> = process.env) {
  // Providers are created lazily on first use, so `next build` (which sets
  // NODE_ENV=production) never constructs a mock.
  if (!mocksAllowed(env)) throw new MockInProductionError(name);
}

interface Labelled {
  readonly isMock: boolean;
  readonly label: string;
}

// ---------------------------------------------------------------- Payment
export const paymentMethods = ["whatsapp", "card", "paypal", "apple_pay", "google_pay", "klarna", "invoice", "sepa"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export const paymentMethodLabel: Record<PaymentMethod, string> = {
  whatsapp: "Pay after confirming by WhatsApp",
  card: "Credit card",
  paypal: "PayPal",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  klarna: "Klarna",
  invoice: "Invoice",
  sepa: "SEPA direct debit",
};

/**
 * "whatsapp" is settled outside the shop (D32): no payment provider is called,
 * nothing is authorised and nothing is captured.
 */
export function isPspMethod(method: PaymentMethod): boolean {
  return method !== "whatsapp";
}

export interface PaymentProvider extends Labelled {
  authorize(input: { orderRef: string; amountCents: number; method: PaymentMethod }): Promise<{ authorizationId: string; status: "authorized" | "declined" }>;
  capture(authorizationId: string, amountCents: number): Promise<{ status: "captured" }>;
  void(authorizationId: string): Promise<{ status: "voided" }>;
}

export class MockPaymentProvider implements PaymentProvider {
  readonly isMock = true;
  readonly label = "Test payment (mock) – no money moves";
  constructor() {
    assertMockAllowed("MockPaymentProvider");
  }
  async authorize(input: { orderRef: string; amountCents: number; method: PaymentMethod }) {
    return { authorizationId: `mockauth_${input.orderRef}_${Date.now().toString(36)}`, status: input.amountCents >= 0 ? ("authorized" as const) : ("declined" as const) };
  }
  async capture() {
    return { status: "captured" as const };
  }
  async void() {
    return { status: "voided" as const };
  }
}

// ---------------------------------------------------------------- Shipping
export interface ShipmentRequest {
  orderRef: string;
  method: string;
  recipientName: string;
  insuredValueCents: number;
  requirements: string[];
}
export interface ShippingProvider extends Labelled {
  createShipment(r: ShipmentRequest): Promise<{ carrier: string; trackingNumber: string; labelSvg: string }>;
  trackingUrl(trackingNumber: string): string;
}

export class MockShippingProvider implements ShippingProvider {
  readonly isMock = true;
  readonly label = "Delivery mock – no real parcel label is created";
  constructor() {
    assertMockAllowed("MockShippingProvider");
  }
  async createShipment(r: ShipmentRequest) {
    const trackingNumber = `MOCK${Math.floor(Math.random() * 1e12).toString().padStart(12, "0")}`;
    const labelSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" role="img" aria-label="Testlabel"><rect width="400" height="240" fill="#fff" stroke="#000"/><text x="16" y="32" font-size="18" font-family="sans-serif">TESTLABEL – NICHT VERSENDEN</text><text x="16" y="72" font-size="14" font-family="sans-serif">Auftrag ${r.orderRef}</text><text x="16" y="96" font-size="14" font-family="sans-serif">${r.method} · Versicherung ${(r.insuredValueCents / 100).toFixed(2)} EUR</text><text x="16" y="200" font-size="22" font-family="monospace">${trackingNumber}</text></svg>`;
    return { carrier: "Mock-Carrier", trackingNumber, labelSvg };
  }
  trackingUrl(trackingNumber: string) {
    return `/konto/bestellungen?tracking=${encodeURIComponent(trackingNumber)}`;
  }
}

// ---------------------------------------------------------------- Email
export interface OutgoingEmail {
  to: string;
  subject: string;
  /** Plain text. Must never contain health data (product names, diagnoses). */
  text: string;
  category: "transactional" | "verification" | "withdrawal" | "newsletter_optin";
}
export interface EmailProvider extends Labelled {
  send(m: OutgoingEmail): Promise<{ id: string }>;
}

/** Forbidden words in e-mails: state names are fine, article names are not. */
export function assertNoHealthDataInEmail(m: OutgoingEmail, forbidden: string[]) {
  const hay = `${m.subject}\n${m.text}`.toLowerCase();
  for (const f of forbidden) if (f && hay.includes(f.toLowerCase())) throw new Error("The e-mail contained order details and was not sent.");
}
