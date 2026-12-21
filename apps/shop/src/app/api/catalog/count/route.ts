import { NextResponse } from "next/server";
import { listProducts, parseFilters, type Scope } from "@/server/catalog";
import { searchProvider } from "@/server/search";

export const dynamic = "force-dynamic";

const specials = ["angebote", "stark-reduziert", "topseller", "sparsets", "coupons", "neuheiten", "eigenmarken"] as const;

async function scopeFromParam(scope: string, q: string | null): Promise<Scope | null> {
  const [kind, value = ""] = scope.split(/:(.*)/s);
  if (kind === "category") return { kind: "category", slug: value };
  if (kind === "brand") return { kind: "brand", slug: value };
  if (kind === "special" && (specials as readonly string[]).includes(value)) return { kind: "special", special: value as (typeof specials)[number] };
  if (kind === "search" && q) return { kind: "ids", ids: (await searchProvider().search(q)).hits.map((h) => h.id) };
  return null;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const obj: Record<string, string[]> = {};
  for (const [k, v] of sp.entries()) (obj[k] ??= []).push(v);
  const scope = await scopeFromParam(sp.get("scope") ?? "", sp.get("q"));
  if (!scope) return NextResponse.json({ total: 0 }, { status: 400 });
  const r = await listProducts({ scope, filters: parseFilters(obj) });
  return NextResponse.json({ total: r.total });
}
