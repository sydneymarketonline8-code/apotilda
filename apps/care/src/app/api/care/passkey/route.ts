import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { brandName, getConfig } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { createSession, currentCustomer } from "@/server/auth";
import { assertSameOrigin, jsonError } from "@/server/security";

/** Passkeys (WebAuthn) for customers: register in the account, sign in without password. */
const CHAL = "wa_chal";
const secret = () => process.env.CART_SECRET ?? "dev-only-cart-secret";
const sign = (v: string) => `${v}.${createHmac("sha256", secret()).update(v).digest("base64url")}`;
const unsign = (s?: string) => {
  if (!s) return null;
  const i = s.lastIndexOf(".");
  const v = s.slice(0, i);
  return sign(v) === s ? v : null;
};

function rp() {
  const u = new URL(getConfig().SHOP_URL);
  return { rpID: u.hostname, origin: u.origin, rpName: brandName() };
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  const body = (await req.json().catch(() => ({}))) as { step?: string; response?: unknown };
  const jar = await cookies();
  const d = await db();
  const { rpID, origin, rpName } = rp();

  if (body.step === "register-options") {
    const c = await currentCustomer();
    if (!c) return jsonError(401, "Please sign in.");
    const existing = await d.select().from(schema.passkeys).where(eq(schema.passkeys.customerId, c.id));
    const opts = await generateRegistrationOptions({ rpName, rpID, userName: c.email, userID: new TextEncoder().encode(c.id), attestationType: "none", excludeCredentials: existing.map((p) => ({ id: p.id })) });
    jar.set(CHAL, sign(opts.challenge), { httpOnly: true, sameSite: "strict", path: "/", maxAge: 300 });
    return NextResponse.json(opts);
  }
  if (body.step === "register-verify") {
    const c = await currentCustomer();
    const challenge = unsign(jar.get(CHAL)?.value);
    if (!c || !challenge) return jsonError(401, "Session expired.");
    const v = await verifyRegistrationResponse({ response: body.response as never, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID });
    if (!v.verified || !v.registrationInfo) return jsonError(422, "The passkey could not be registered.");
    const cred = v.registrationInfo.credential;
    await d.insert(schema.passkeys).values({ id: cred.id, customerId: c.id, publicKey: Buffer.from(cred.publicKey).toString("base64url"), counter: cred.counter, transports: cred.transports ?? [] });
    jar.delete(CHAL);
    await audit("CUSTOMER", c.id, "passkey.register", `customer:${c.id}`);
    return NextResponse.json({ ok: true });
  }
  if (body.step === "login-options") {
    const opts = await generateAuthenticationOptions({ rpID, userVerification: "preferred" });
    jar.set(CHAL, sign(opts.challenge), { httpOnly: true, sameSite: "strict", path: "/", maxAge: 300 });
    return NextResponse.json(opts);
  }
  if (body.step === "login-verify") {
    const challenge = unsign(jar.get(CHAL)?.value);
    const resp = body.response as { id?: string } | undefined;
    if (!challenge || !resp?.id) return jsonError(401, "Session expired.");
    const [pk] = await d.select().from(schema.passkeys).where(eq(schema.passkeys.id, resp.id));
    if (!pk) return jsonError(401, "Passkey not recognised.");
    const v = await verifyAuthenticationResponse({
      response: body.response as never,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: { id: pk.id, publicKey: new Uint8Array(Buffer.from(pk.publicKey, "base64url")), counter: pk.counter, transports: pk.transports as never },
    });
    if (!v.verified) return jsonError(401, "Sign-in failed.");
    await d.update(schema.passkeys).set({ counter: v.authenticationInfo.newCounter }).where(eq(schema.passkeys.id, pk.id));
    jar.delete(CHAL);
    await createSession("customer", pk.customerId);
    await audit("CUSTOMER", pk.customerId, "account.login", `customer:${pk.customerId}`, { method: "passkey" });
    return NextResponse.json({ ok: true });
  }
  return jsonError(400, "Unknown step.");
}
