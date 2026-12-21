import type { ReactNode } from "react";
import type { Permission } from "@pharmacy/core";
import { requireStaff, staffCan } from "@/server/auth";

const links: [string, string, Permission][] = [
  ["/team/bestellungen", "Orders & dispatch", "orders.view"],
  ["/team/nachrichten", "Messages", "messages.answer"],
  ["/team/produkte", "Products", "products.edit"],
  ["/team/cms", "CMS", "cms.edit"],
  ["/team/moderation", "Moderation", "moderation"],
  ["/team/sicherheit", "Product safety", "safety.reports"],
  ["/team/audit", "Audit log", "audit.view"],
];

export default async function Intern({ children }: { children: ReactNode }) {
  const s = await requireStaff();
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
      <nav aria-label="Back Office">
        <p className="mb-1 font-bold">{s.name}</p>
        <p className="mb-3 text-sm text-ink-muted">Roles: {s.roles.join(", ")}</p>
        <ul className="card divide-y divide-line">
          <li>
            <a href="/team" className="flex min-h-[44px] items-center px-3 hover:bg-canvas">
              Overview
            </a>
          </li>
          {links
            .filter(([, , p]) => staffCan(s, p))
            .map(([h, l]) => (
              <li key={h}>
                <a href={h} className="flex min-h-[44px] items-center px-3 hover:bg-canvas">
                  {l}
                </a>
              </li>
            ))}
        </ul>
        <form action="/api/care/team/logout" method="post" className="mt-3">
          <button className="btn btn-ghost">Sign out</button>
        </form>
      </nav>
      <div>{children}</div>
    </div>
  );
}
