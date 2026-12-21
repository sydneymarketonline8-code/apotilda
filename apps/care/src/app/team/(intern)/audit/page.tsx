import { desc } from "drizzle-orm";
import { formatDateTime } from "@pharmacy/core";
import { db, schema } from "@/db/client";
import { audit, verifyAuditChain } from "@/server/audit";
import { requireStaff } from "@/server/auth";

export const metadata = { title: "Audit log" };

/** Append-only, hash-chained audit log (UPDATE/DELETE blocked by a database trigger). */
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ aktion?: string }> }) {
  const s = await requireStaff("audit.view");
  const { aktion } = await searchParams;
  await audit("STAFF", s.id, "audit.view", "audit_log");
  const chain = await verifyAuditChain();
  const rows = await (await db()).select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(200);
  const filtered = aktion ? rows.filter((r) => r.action.startsWith(aktion)) : rows;
  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Audit log</h1>
      <p className={chain.ok ? "badge mb-4" : "badge mb-4 bg-danger-bg text-danger"} data-testid="audit-chain">
        {chain.ok ? "Hash chain intact" : `Hash chain broken at entry ${chain.brokenAt}`}
      </p>
      <form className="mb-4 flex gap-2">
        <label className="sr-only" htmlFor="af">
          Filter by action
        </label>
        <input id="af" name="aktion" defaultValue={aktion} className="field" placeholder="e.g. order.transition" />
        <button className="btn btn-secondary">Filter</button>
      </form>
      <table className="card w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className="p-2">Time</th>
            <th className="p-2">Actor</th>
            <th className="p-2">Action</th>
            <th className="p-2">Object</th>
            <th className="p-2">Details</th>
          </tr>
        </thead>
        <tbody data-testid="audit-rows">
          {filtered.map((r) => (
            <tr key={r.id} className="border-b border-line">
              <td className="p-2">{formatDateTime(r.at)}</td>
              <td className="p-2">
                {r.actorType} {r.actorId?.slice(0, 8)}
              </td>
              <td className="p-2">{r.action}</td>
              <td className="p-2">{r.subject}</td>
              <td className="p-2">{JSON.stringify(r.detail)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
