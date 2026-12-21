import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { audit } from "@/server/audit";
import { sha256 } from "@/server/crypto";

export const metadata = { title: "Confirm your e-mail" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  let ok = false;
  if (token && token.length < 100) {
    const d = await db();
    const [t] = await d.select().from(schema.emailTokens).where(and(eq(schema.emailTokens.id, sha256(token)), gt(schema.emailTokens.expiresAt, new Date())));
    if (t) {
      await d.update(schema.customers).set({ emailVerifiedAt: new Date() }).where(eq(schema.customers.id, t.customerId));
      await d.delete(schema.emailTokens).where(eq(schema.emailTokens.id, t.id));
      await audit("CUSTOMER", t.customerId, "account.verify_email", `customer:${t.customerId}`);
      ok = true;
    }
  }
  return (
    <div className="container-page max-w-xl py-8">
      <h1 className="mb-4 text-2xl font-bold">{ok ? "E-mail address confirmed" : "Invalid link"}</h1>
      <p className="mb-4">{ok ? "Thank you. Your customer account is now fully usable." : "This confirmation link has expired or has already been used."}</p>
      <a href="/konto" className="btn btn-primary">
        To my account
      </a>
    </div>
  );
}
