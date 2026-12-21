import { z } from "zod";

/**
 * Project inputs (section 1 of the build brief). Every value can be overridden
 * through an environment variable of the same name. A value of "TODO" (or an
 * empty string) means "not yet provided by the owner".
 */
const TODO = "TODO";

const money = z.coerce.number().nonnegative();

export const configSchema = z.object({
  BRAND_NAME: z.string().default(TODO),
  DOMAIN: z.string().default(TODO),
  COMPANY_NAME: z.string().default(TODO),
  MANAGING_DIRECTOR: z.string().default(TODO),
  ADDRESS: z.string().default(TODO),
  PHONE: z.string().default(TODO),
  EMAIL: z.string().default(TODO),
  COMMERCIAL_REGISTER: z.string().default(TODO),
  VAT_ID: z.string().default(TODO),
  DATA_PROTECTION_OFFICER: z.string().default(TODO),
  HOTLINE_HOURS: z.string().default("Mon–Fri 8am–8pm, Sat 9am–1pm"),
  SHIPPING_FEE: money.default(3.99),
  FREE_SHIPPING_FROM: money.default(19.9),
  FREE_SHIPPING_FROM_COLD: money.default(50),
  SHOP_URL: z.string().default("http://localhost:3100"),
  CARE_URL: z.string().default("http://localhost:3101"),
  /**
   * WhatsApp number of the pharmacy, in any common notation (+49 …, 0049 …, 0 …).
   * Never hardcoded: while it is empty the confirmation page says that the
   * channel is not configured instead of showing a dead button.
   */
  WHATSAPP_NUMBER: z.string().default(""),
  /**
   * "whatsapp" (default): no online payment at all. The customer finishes
   * checkout and sends the order summary to the pharmacy; the order is binding
   * only with that message. "online": the payment methods of section 7 (PSP)
   * are offered and authorised at checkout as before.
   */
  CHECKOUT_MODE: z.enum(["whatsapp", "online"]).default("whatsapp"),
});

export type AppConfig = z.infer<typeof configSchema>;

export function isPlaceholder(value: string | undefined | null): boolean {
  if (!value) return true;
  const v = value.trim();
  return v === "" || /^todo\b/i.test(v) || /\bTODO\b/.test(v);
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const picked: Record<string, string> = {};
  for (const key of Object.keys(configSchema.shape)) {
    const v = env[key];
    if (v !== undefined && v !== "") picked[key] = v;
  }
  return configSchema.parse(picked);
}

let cached: AppConfig | undefined;
export function getConfig(): AppConfig {
  if (!cached) cached = loadConfig();
  return cached;
}

/** Used by tests only. */
export function resetConfigCache() {
  cached = undefined;
}

/** Display name for the brand. Falls back to a neutral development label. */
export function brandName(cfg: AppConfig = getConfig()): string {
  return isPlaceholder(cfg.BRAND_NAME) ? "Demo-Shop" : cfg.BRAND_NAME;
}

/** Renders a config value or a visible TODO marker for legal pages. */
export function cfgOrTodo(value: string): string {
  return isPlaceholder(value) ? "[TODO: to be supplied by the operator]" : value;
}

/**
 * Prescription intake is withdrawn with the pharmacy business model (D38). Typed as
 * boolean (not the literal false) so the handlers behind it stay reachable code until
 * the prescription pages and routes are removed with the rest of the pharmacy surface.
 */
export const PRESCRIPTIONS_ENABLED: boolean = false;

/** True while the order is confirmed over WhatsApp instead of an online payment (D32). */
export function isWhatsAppCheckout(cfg: AppConfig = getConfig()): boolean {
  return cfg.CHECKOUT_MODE === "whatsapp";
}

/** The catalogue holds placeholder articles only until real master data is imported (D34). */
export const PLACEHOLDER_CATALOGUE_NOTICE = "Placeholder assortment: every article is invented and exists only to test how the shop looks and works.";
