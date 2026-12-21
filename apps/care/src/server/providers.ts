import "server-only";
import { assertMockAllowed, MockPaymentProvider, MockShippingProvider, type EmailProvider, type OutgoingEmail, type PaymentProvider, type ShippingProvider } from "@pharmacy/core";
import { db, schema } from "@/db/client";

/**
 * Lazily created providers. Real adapters are selected by environment
 * variables once they exist (see GO-LIVE.md); until then the labelled mocks
 * are used, and they throw when NODE_ENV=production.
 */
const g = globalThis as unknown as { __providers?: Record<string, unknown> };
g.__providers ??= {};
function once<T>(k: string, make: () => T): T {
  return (g.__providers![k] ??= make()) as T;
}

export const payment = (): PaymentProvider => once("payment", () => new MockPaymentProvider());
export const shipping = (): ShippingProvider => once("shipping", () => new MockShippingProvider());
/** Mock e-mail: writes to the outbox table, readable at /dev/postfach in development. */
class OutboxEmailProvider implements EmailProvider {
  readonly isMock = true;
  readonly label = "E-mail mock – messages land in the development mailbox";
  constructor() {
    assertMockAllowed("OutboxEmailProvider");
  }
  async send(m: OutgoingEmail) {
    const d = await db();
    const [row] = await d.insert(schema.outbox).values({ to: m.to, subject: m.subject, text: m.text, category: m.category }).returning({ id: schema.outbox.id });
    return { id: String(row!.id) };
  }
}
export const email = (): EmailProvider => once("email", () => new OutboxEmailProvider());

/** Malware scanning on uploads. Mock: type sniffing, size limit and the EICAR test signature. */
export interface MalwareScanner {
  scan(buf: Buffer): Promise<{ ok: true; mime: string } | { ok: false; reason: string }>;
}
class MockMalwareScanner implements MalwareScanner {
  constructor() {
    assertMockAllowed("MockMalwareScanner");
  }
  async scan(buf: Buffer) {
    if (buf.length > 8 * 1024 * 1024) return { ok: false as const, reason: "File too large (max. 8 MB)." };
    if (buf.includes(Buffer.from("EICAR-STANDARD-ANTIVIRUS-TEST-FILE"))) return { ok: false as const, reason: "The file was identified as malicious." };
    if (buf[0] === 0xff && buf[1] === 0xd8) return { ok: true as const, mime: "image/jpeg" };
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ok: true as const, mime: "image/png" };
    if (buf.subarray(0, 4).toString() === "%PDF") return { ok: true as const, mime: "application/pdf" };
    return { ok: false as const, reason: "Only JPEG, PNG or PDF." };
  }
}
export const malwareScanner = (): MalwareScanner => once("scan", () => new MockMalwareScanner());
