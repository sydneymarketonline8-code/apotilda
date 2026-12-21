"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  ["/konto", "Overview"],
  ["/konto/bestellungen", "Orders"],
  ["/konto/adressen", "Addresses"],
  ["/konto/punkte", "Points"],
  ["/konto/nachrichten", "Messages"],
  ["/konto/datenschutz", "Privacy"],
  ["/konto/sicherheit", "Security"],
] as const;

export function KontoNav() {
  const p = usePathname();
  return (
    <nav aria-label="Customer account">
      <ul className="card divide-y divide-line">
        {items.map(([href, label]) => (
          <li key={href}>
            <Link href={href} aria-current={p === href ? "page" : undefined} className={`flex min-h-[44px] items-center px-3 ${p === href ? "bg-primary-50 font-bold text-primary-800" : "hover:bg-canvas"}`}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
