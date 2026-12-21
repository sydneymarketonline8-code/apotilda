import type { Metadata } from "next";
import Link from "@pharmacy/ui/ZoneLink";
import { allBrands } from "@/server/catalog";

export const metadata: Metadata = { title: "Brands A–Z", alternates: { canonical: "/marken" } };

export default async function BrandsPage() {
  const brands = (await allBrands()).filter((b) => b.slug !== "demopharm");
  return (
    <div className="container-page py-6">
      <h1 className="mb-4 text-2xl font-bold md:text-3xl">Brands A–Z</h1>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {brands.map((b) => (
          <li key={b.slug}>
            <Link href={`/marken/${b.slug}`} className="card flex min-h-[64px] items-center justify-between p-4 font-bold hover:border-primary-600">
              {b.name}
              {b.ownBrand && <span className="badge badge-neutral">Own brand</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
