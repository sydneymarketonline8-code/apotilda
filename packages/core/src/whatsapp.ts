/**
 * Order confirmation over WhatsApp (D32).
 *
 * While CHECKOUT_MODE=whatsapp the shop takes no online payment: the customer
 * finishes checkout, lands on the confirmation screen and sends the order
 * summary to the pharmacy. The order is binding only with that message.
 *
 * Pure functions, no I/O: the number and the brand come from the config, the
 * order data from the care database, so this module can be unit-tested and
 * reused by any other channel (SMS, e-mail) later.
 */
import { formatPrice } from "./format";

export interface WhatsAppItem {
  name: string;
  packLabel?: string | null;
  quantity: number;
  unitPriceCents: number;
}

export interface WhatsAppDelivery {
  name: string;
  street: string;
  zip: string;
  city: string;
  country?: string;
  packstation?: string | null;
  postNumber?: string | null;
}

export interface WhatsAppOrder {
  brand: string;
  ref: string;
  customerName: string;
  items: WhatsAppItem[];
  subtotalCents?: number | null;
  discountCents?: number | null;
  shippingCents?: number | null;
  totalCents: number;
  delivery: WhatsAppDelivery;
  shippingMethodLabel?: string | null;
  phone?: string | null;
  email?: string | null;
}

/**
 * Digits only, in international form without "+" (wa.me accepts nothing else).
 * Accepts "+49 170 1234567", "0049170…", "0170…" (assumed German) and refuses
 * anything that is not a plausible phone number.
 */
export function normalizeWhatsAppNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let v = raw.trim().replace(/[\s/()-]/g, "");
  if (!v) return null;
  if (v.startsWith("+")) v = v.slice(1);
  else if (v.startsWith("00")) v = v.slice(2);
  else if (v.startsWith("0")) v = `49${v.slice(1)}`; // national German format
  if (!/^\d{8,15}$/.test(v)) return null;
  return v;
}

/** The pre-filled message. Plain text: WhatsApp renders *bold* between asterisks. */
export function buildWhatsAppOrderMessage(o: WhatsAppOrder): string {
  const d = o.delivery;
  const lines: string[] = [
    `*Order ${o.ref}* – ${o.brand}`,
    "",
    `Name: ${o.customerName}`,
    `Order number: ${o.ref}`,
    "",
    "*Items*",
  ];
  for (const i of o.items) {
    const pack = i.packLabel ? `, ${i.packLabel}` : "";
    lines.push(`• ${i.quantity} × ${i.name}${pack} – ${formatPrice(i.unitPriceCents)} each = ${formatPrice(i.unitPriceCents * i.quantity)}`);
  }
  lines.push("");
  if (typeof o.subtotalCents === "number") lines.push(`Subtotal: ${formatPrice(o.subtotalCents)}`);
  if (o.discountCents) lines.push(`Discount: -${formatPrice(o.discountCents)}`);
  if (typeof o.shippingCents === "number") lines.push(`Delivery: ${o.shippingCents === 0 ? "free" : formatPrice(o.shippingCents)}`);
  lines.push(`*Total: ${formatPrice(o.totalCents)}*`);
  lines.push("");
  lines.push("*Delivery address*");
  lines.push(d.name);
  if (d.packstation) {
    lines.push(`Parcel locker ${d.packstation}`);
    if (d.postNumber) lines.push(`Post number ${d.postNumber}`);
  } else {
    lines.push(d.street);
  }
  lines.push(`${d.zip} ${d.city}${d.country && d.country !== "DE" ? `, ${d.country}` : ""}`);
  if (o.shippingMethodLabel) lines.push(`Delivery method: ${o.shippingMethodLabel}`);
  if (o.phone) lines.push(`Phone: ${o.phone}`);
  if (o.email) lines.push(`E-mail: ${o.email}`);
  lines.push("");
  lines.push("I am sending this order for confirmation.");
  return lines.join("\n");
}

/** wa.me deep link. Returns null when no usable number is configured. */
export function whatsAppLink(number: string | null | undefined, message: string): string | null {
  const n = normalizeWhatsAppNumber(number);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}

/** Shown wherever the order is not binding yet. */
export const WHATSAPP_PENDING_NOTICE =
  "Your order becomes binding only once you have sent us the order details by WhatsApp. We start processing it after that.";
