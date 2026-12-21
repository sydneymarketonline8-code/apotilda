import type { ReactNode } from "react";
import { requireCustomer } from "@/server/auth";
import { logout } from "@/server/account-actions";
import { KontoNav } from "@/components/KontoNav";

export default async function KontoLayout({ children }: { children: ReactNode }) {
  const c = await requireCustomer("/konto");
  return (
    <div className="container-page grid gap-6 py-6 lg:grid-cols-[15rem_1fr]">
      <aside>
        <p className="mb-2 font-bold">
          {c.firstName} {c.lastName}
        </p>
        <KontoNav />
        <form action={logout} className="mt-3">
          <button className="btn btn-ghost">Sign out</button>
        </form>
      </aside>
      <div>{children}</div>
    </div>
  );
}
