import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { hasPermission, type Permission, type StaffRole } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { randomToken, sha256 } from "./crypto";

export const CUSTOMER_COOKIE = "care_session";
export const STAFF_COOKIE = "team_session";
const CUSTOMER_TTL_H = 24 * 7;
const STAFF_TTL_H = 10;
export const REAUTH_WINDOW_MS = 5 * 60 * 1000;

const cookieOpts = (maxAgeH: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: maxAgeH * 3600 });

export async function createSession(subjectType: "customer" | "staff", subjectId: string) {
  const token = randomToken();
  const ttl = subjectType === "staff" ? STAFF_TTL_H : CUSTOMER_TTL_H;
  const d = await db();
  await d.insert(schema.sessions).values({ id: sha256(token), subjectType, subjectId, expiresAt: new Date(Date.now() + ttl * 3600_000), reauthAt: null }); // releases always need an explicit step-up (password re-entry), not just the login
  (await cookies()).set(subjectType === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE, token, cookieOpts(ttl));
}

export async function destroySession(subjectType: "customer" | "staff") {
  const jar = await cookies();
  const name = subjectType === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE;
  const t = jar.get(name)?.value;
  if (t) await (await db()).delete(schema.sessions).where(eq(schema.sessions.id, sha256(t)));
  jar.delete(name);
}

async function sessionFor(cookieName: string, type: "customer" | "staff") {
  const t = (await cookies()).get(cookieName)?.value;
  if (!t) return null;
  const d = await db();
  const [s] = await d
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.id, sha256(t)), eq(schema.sessions.subjectType, type), gt(schema.sessions.expiresAt, new Date())));
  return s ?? null;
}

export async function currentCustomer() {
  const s = await sessionFor(CUSTOMER_COOKIE, "customer");
  if (!s) return null;
  const [c] = await (await db()).select().from(schema.customers).where(eq(schema.customers.id, s.subjectId));
  return c ? { ...c, sessionId: s.id } : null;
}

export async function requireCustomer(next = "/konto") {
  const c = await currentCustomer();
  if (!c) redirect(`/anmelden?next=${encodeURIComponent(next)}`);
  return c;
}

export async function currentStaff() {
  const s = await sessionFor(STAFF_COOKIE, "staff");
  if (!s) return null;
  const [m] = await (await db()).select().from(schema.staff).where(and(eq(schema.staff.id, s.subjectId), eq(schema.staff.active, true)));
  return m ? { ...m, session: s } : null;
}

export type StaffUser = NonNullable<Awaited<ReturnType<typeof currentStaff>>>;

export async function requireStaff(perm?: Permission): Promise<StaffUser> {
  const m = await currentStaff();
  if (!m) redirect("/team/anmelden");
  if (perm && !hasPermission(m.roles as StaffRole[], perm)) redirect("/team?fehlt=berechtigung");
  return m;
}

export function staffCan(m: { roles: string[] }, perm: Permission) {
  return hasPermission(m.roles as StaffRole[], perm);
}

export function isRecentlyReauthenticated(s: { reauthAt: Date | null }) {
  return !!s.reauthAt && Date.now() - new Date(s.reauthAt).getTime() < REAUTH_WINDOW_MS;
}
