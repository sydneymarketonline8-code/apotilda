import "server-only";
import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { sha256 } from "./crypto";

/**
 * Immutable audit log. Each entry carries the hash of the previous entry, so
 * tampering is detectable; the database also rejects UPDATE, DELETE and TRUNCATE.
 * Details must not contain health data in clear text (ids only).
 */

/** Canonical JSON (sorted keys): jsonb does not preserve key order, the hash must not depend on it. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v instanceof Date ? v.toISOString() : v);
}

const entryHash = (prev: string, at: Date, actorType: string, actorId: string | null, action: string, subject: string, detail: Record<string, unknown>) =>
  sha256(canonical([prev, at.toISOString(), actorType, actorId, action, subject, detail]));

const AUDIT_LOCK = 739_201; // advisory lock key: one writer at a time, across processes and instances

export async function audit(actorType: string, actorId: string | null, action: string, subject: string, detail: Record<string, unknown> = {}) {
  const d = await db();
  // Round-trip through JSON so the stored jsonb and the hashed value are the same data.
  const clean = JSON.parse(JSON.stringify(detail)) as Record<string, unknown>;
  await d.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${AUDIT_LOCK})`);
    const [last] = await tx.select({ hash: schema.auditLog.hash }).from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(1);
    const prevHash = last?.hash ?? "genesis";
    const at = new Date();
    await tx.insert(schema.auditLog).values({ at, actorType, actorId, action, subject, detail: clean, prevHash, hash: entryHash(prevHash, at, actorType, actorId, action, subject, clean) });
  });
}

export async function verifyAuditChain(): Promise<{ ok: boolean; brokenAt?: number }> {
  const d = await db();
  const rows = await d.select().from(schema.auditLog).orderBy(schema.auditLog.id);
  let prev = "genesis";
  for (const r of rows) {
    if (r.prevHash !== prev || r.hash !== entryHash(prev, r.at, r.actorType, r.actorId, r.action, r.subject, r.detail)) return { ok: false, brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true };
}
