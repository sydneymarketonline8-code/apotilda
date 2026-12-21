import { sql } from "drizzle-orm";
import { statusLabel } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { requireStaff } from "@/server/auth";

export default async function TeamHome({ searchParams }: { searchParams: Promise<{ fehlt?: string }> }) {
  const s = await requireStaff();
  const { fehlt } = await searchParams;
  const counts = await (await db()).select({ status: schema.orders.status, n: sql<number>`count(*)::int` }).from(schema.orders).groupBy(schema.orders.status);
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Hello, {s.name}</h1>
      {fehlt && (
        <p role="alert" className="card mb-4 border-danger bg-danger-bg p-3 text-danger">
          You do not have permission for that area.
        </p>
      )}
      <ul className="grid gap-3 sm:grid-cols-3">
        {counts.map((c) => (
          <li key={c.status} className="card p-4">
            <p className="text-3xl font-bold">{c.n}</p>
            <p>{statusLabel(c.status)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
