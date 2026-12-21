/**
 * Order state machine. Every transition is checked here and audited by the
 * caller (apps/care/src/server/orders.ts). The pharmaceutical review states
 * (`original_ausstehend`, `in_pruefung`) and the prescription expiry
 * (`abgelaufen`) went with the prescription workflow (D41); orders now run
 * placed → confirmed → paid → packed → shipped, with a customer query and the
 * two refusal states as the branches.
 */

export const orderStates = [
  "eingereicht",
  "rueckfrage",
  "freigegeben",
  "bezahlt",
  "verpackt",
  "versendet",
  "zugestellt",
  "abgelehnt",
  "storniert",
] as const;
export type OrderState = (typeof orderStates)[number];

/**
 * The state ids stay German: they are stored in `orders.status` and in the history of every
 * past order. Only the labels shown to the reader are translated (D46).
 */
export const orderStateLabel: Record<OrderState, string> = {
  eingereicht: "Received",
  rueckfrage: "Query open",
  freigegeben: "Confirmed",
  bezahlt: "Paid",
  verpackt: "Packed",
  versendet: "Dispatched",
  zugestellt: "Delivered",
  abgelehnt: "Refused",
  storniert: "Cancelled",
};

/**
 * Labels a status read from stored history, including the states that orders
 * placed before D41 may still carry in `order_events`.
 */
const legacyStateLabel: Record<string, string> = {
  original_ausstehend: "Awaiting original document (historic)",
  in_pruefung: "Under review (historic)",
  abgelaufen: "Expired (historic)",
};

export function statusLabel(status: string): string {
  return (orderStateLabel as Record<string, string>)[status] ?? legacyStateLabel[status] ?? status;
}

export const staffRoles = ["ADMIN", "PHARMACIST", "PTA", "LOGISTICS", "CONTENT", "SUPPORT"] as const;
export type StaffRole = (typeof staffRoles)[number];
export type Actor = StaffRole | "CUSTOMER" | "SYSTEM";

const transitions: Record<OrderState, Partial<Record<OrderState, Actor[]>>> = {
  eingereicht: {
    // Every order is confirmed automatically on creation; staff may also do it
    // by hand after a query, and may refuse or cancel an order.
    freigegeben: ["SYSTEM", "PHARMACIST", "PTA"],
    rueckfrage: ["PHARMACIST", "PTA"],
    storniert: ["CUSTOMER", "SUPPORT", "PHARMACIST"],
    abgelehnt: ["PHARMACIST"],
  },
  rueckfrage: {
    eingereicht: ["PHARMACIST", "PTA", "CUSTOMER"],
    freigegeben: ["PHARMACIST", "PTA"],
    abgelehnt: ["PHARMACIST"],
    storniert: ["CUSTOMER", "SUPPORT", "PHARMACIST"],
  },
  freigegeben: {
    // SYSTEM books the capture of a payment provider. With WhatsApp confirmation
    // (D32) no provider is involved, so a staff member books the incoming payment
    // by hand; the audit trail records who did it.
    bezahlt: ["SYSTEM", "PHARMACIST", "PTA", "SUPPORT"],
    storniert: ["CUSTOMER", "SUPPORT", "PHARMACIST"],
  },
  bezahlt: {
    verpackt: ["LOGISTICS", "PHARMACIST", "PTA"],
    storniert: ["SUPPORT", "PHARMACIST"],
  },
  verpackt: {
    versendet: ["LOGISTICS"],
  },
  versendet: {
    zugestellt: ["SYSTEM", "LOGISTICS"],
  },
  zugestellt: {},
  abgelehnt: {},
  storniert: {},
};

export interface TransitionContext {
  /** Staff member re-authenticated within the last few minutes. */
  recentlyReauthenticated?: boolean;
  /** Customer requesting cancellation must own the order (checked by caller). */
}

export type TransitionCheck = { ok: true } | { ok: false; code: "invalid_transition" | "forbidden_role" | "reauth_required"; message: string };

export function canTransition(from: OrderState, to: OrderState, actor: Actor, ctx: TransitionContext): TransitionCheck {
  const allowed = transitions[from]?.[to];
  if (!allowed) return { ok: false, code: "invalid_transition", message: `The step ${from} → ${to} is not allowed.` };
  // ADMIN does not inherit order-handling powers (least privilege).
  if (!allowed.includes(actor)) return { ok: false, code: "forbidden_role", message: `The role ${actor} may not set "${orderStateLabel[to]}".` };
  if (to === "freigegeben" && actor === "PHARMACIST" && !ctx.recentlyReauthenticated) {
    return { ok: false, code: "reauth_required", message: "Please confirm with your password before releasing this order." };
  }
  return { ok: true };
}

export function nextStates(from: OrderState): OrderState[] {
  return Object.keys(transitions[from] ?? {}) as OrderState[];
}

export const terminalStates: OrderState[] = ["zugestellt", "abgelehnt", "storniert"];

/** Least-privilege permission matrix for the back office. */
export const permissions = {
  "queue.view": ["PHARMACIST", "PTA"],
  "orders.release": ["PHARMACIST", "PTA"],
  "orders.refuse": ["PHARMACIST"],
  "orders.query": ["PHARMACIST", "PTA"],
  "orders.view": ["PHARMACIST", "PTA", "LOGISTICS", "SUPPORT", "ADMIN"],
  "orders.pack": ["LOGISTICS", "PHARMACIST", "PTA"],
  "orders.ship": ["LOGISTICS"],
  "orders.cancel": ["SUPPORT", "PHARMACIST"],
  "products.edit": ["ADMIN", "CONTENT", "PHARMACIST"],
  "products.flags": ["ADMIN", "PHARMACIST"],
  "cms.edit": ["ADMIN", "CONTENT"],
  "articles.review": ["PHARMACIST"],
  "moderation": ["SUPPORT", "CONTENT", "PHARMACIST"],
  "safety.reports": ["PHARMACIST"],
  "safety.recall": ["PHARMACIST", "ADMIN"],
  "audit.view": ["ADMIN"],
  "staff.manage": ["ADMIN"],
  "messages.answer": ["PHARMACIST", "PTA"],
  "withdrawals.view": ["SUPPORT", "ADMIN"],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof permissions;

export function hasPermission(roles: readonly StaffRole[], perm: Permission): boolean {
  const allowed = permissions[perm] as readonly StaffRole[];
  return roles.some((r) => allowed.includes(r));
}
