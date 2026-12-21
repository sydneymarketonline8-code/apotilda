/**
 * apps/care database. Treated as health data in full: an order alone can
 * reveal a condition. Free-text and prescription fields marked (enc) are
 * stored with field-level AES-256-GCM encryption (src/server/crypto.ts).
 */
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uuid } from "drizzle-orm/pg-core";

const ts = (n: string) => timestamp(n, { withTimezone: true });

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: ts("email_verified_at"),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: text("phone"),
  points: integer("points").notNull().default(0),
  deletionRequestedAt: ts("deletion_requested_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const passkeys = pgTable("passkeys", {
  id: text("id").primaryKey(), // credential id (base64url)
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  publicKey: text("public_key").notNull(),
  counter: integer("counter").notNull().default(0),
  transports: jsonb("transports").$type<string[]>().notNull().default([]),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const staff = pgTable("staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  roles: jsonb("roles").$type<("ADMIN" | "PHARMACIST" | "PTA" | "LOGISTICS" | "CONTENT" | "SUPPORT")[]>().notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  subjectType: text("subject_type", { enum: ["customer", "staff"] }).notNull(),
  subjectId: uuid("subject_id").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
  reauthAt: ts("reauth_at"),
  challenge: text("challenge"), // WebAuthn challenge
});

export const emailTokens = pgTable("email_tokens", {
  id: text("id").primaryKey(), // sha256 of token
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  purpose: text("purpose", { enum: ["verify"] }).notNull(),
  expiresAt: ts("expires_at").notNull(),
});

export const consents = pgTable("consents", {
  id: serial("id").primaryKey(),
  customerId: uuid("customer_id").references(() => customers.id),
  orderId: uuid("order_id"),
  kind: text("kind", { enum: ["terms", "privacy_notice", "marketing"] }).notNull(),
  version: text("version").notNull(),
  text: text("text").notNull(),
  givenAt: ts("given_at").notNull().defaultNow(),
  withdrawnAt: ts("withdrawn_at"),
});

export const addresses = pgTable("addresses", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  kind: text("kind", { enum: ["home", "packstation"] }).notNull().default("home"),
  name: text("name").notNull(),
  street: text("street").notNull(),
  zip: text("zip").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull().default("DE"),
});

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    customerId: uuid("customer_id").references(() => customers.id),
    guestEmail: text("guest_email"),
    guestTokenHash: text("guest_token_hash"),
    status: text("status").notNull(),
    shippingMethod: text("shipping_method").notNull(),
    shippingAddress: jsonb("shipping_address").$type<{ name: string; street: string; zip: string; city: string; country: string; packstation?: string; postNumber?: string }>().notNull(),
    phone: text("phone"),
    paymentMethod: text("payment_method").notNull(),
    paymentAuthId: text("payment_auth_id"),
    subtotalCents: integer("subtotal_cents").notNull().default(0),
    discountCents: integer("discount_cents").notNull().default(0),
    shippingCents: integer("shipping_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    couponCode: text("coupon_code"),
    pointsEarned: integer("points_earned").notNull().default(0),
    insuredValueCents: integer("insured_value_cents").notNull().default(0),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    deliveryAttempts: integer("delivery_attempts").notNull().default(0),
    misuseSuspected: boolean("misuse_suspected").notNull().default(false),
    refusalReason: text("refusal_reason"),
    releasedBy: uuid("released_by"),
    releasedAt: ts("released_at"),
    dispatchDeadline: ts("dispatch_deadline"),
    delayNotifiedAt: ts("delay_notified_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("orders_customer_idx").on(t.customerId), index("orders_status_idx").on(t.status)],
);

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  productId: text("product_id").notNull(),
  name: text("name").notNull(),
  packLabel: text("pack_label").notNull(),
  quantity: integer("quantity").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
  discountCents: integer("discount_cents").notNull().default(0),
  /** Snapshot columns of orders placed before D41. Nullable: new items no longer carry them. */
  saleType: text("sale_type"),
  activeIngredients: jsonb("active_ingredients").$type<string[]>().notNull().default([]),
  flags: jsonb("flags").$type<{ coldChain: boolean }>().notNull(),
  batch: text("batch"),
});

export const orderEvents = pgTable("order_events", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  actorType: text("actor_type").notNull(),
  actorId: text("actor_id"),
  noteEnc: text("note_enc"),
  at: ts("at").notNull().defaultNow(),
});

/** Append-only, hash-chained. UPDATE/DELETE are blocked by a trigger (see migration). */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  at: ts("at").notNull().defaultNow(),
  actorType: text("actor_type").notNull(),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  subject: text("subject").notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  orderId: uuid("order_id"),
  direction: text("direction", { enum: ["from_customer", "from_pharmacy"] }).notNull(),
  staffId: uuid("staff_id"),
  bodyEnc: text("body_enc").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  readAt: ts("read_at"),
});

export const withdrawals = pgTable("withdrawals", {
  id: uuid("id").primaryKey().defaultRandom(),
  ref: text("ref").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  orderRef: text("order_ref"),
  statement: text("statement").notNull(),
  confirmedAt: ts("confirmed_at").notNull(),
  receiptSentAt: ts("receipt_sent_at"),
});

export const outbox = pgTable("outbox", {
  id: serial("id").primaryKey(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  text: text("text").notNull(),
  category: text("category").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const adverseEvents = pgTable("adverse_events", {
  id: serial("id").primaryKey(),
  productId: text("product_id").notNull(),
  batch: text("batch"),
  reporterType: text("reporter_type", { enum: ["customer", "staff"] }).notNull(),
  descriptionEnc: text("description_enc").notNull(),
  status: text("status", { enum: ["neu", "in_bearbeitung", "gemeldet", "abgeschlossen"] }).notNull().default("neu"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const recalls = pgTable("recalls", {
  id: serial("id").primaryKey(),
  productId: text("product_id").notNull(),
  batch: text("batch"),
  reason: text("reason").notNull(),
  createdBy: uuid("created_by").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  notifiedCount: integer("notified_count").notNull().default(0),
});

export const dataRequests = pgTable("data_requests", {
  id: serial("id").primaryKey(),
  customerId: uuid("customer_id").notNull(),
  kind: text("kind", { enum: ["export", "deletion"] }).notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  completedAt: ts("completed_at"),
});
