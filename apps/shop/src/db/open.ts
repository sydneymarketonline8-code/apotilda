import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db<S extends Record<string, unknown>> = PgDatabase<PgQueryResultHKT, S> & { $raw: (sql: string) => Promise<any[]> };

/**
 * Opens either a real PostgreSQL server (when a postgres:// URL is given) or
 * an embedded PGlite database in `dataDir` for local development.
 */
export async function openDatabase<S extends Record<string, unknown>>(schema: S, url: string | undefined, dataDir: string): Promise<Db<S>> {
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: url, max: 10 });
    const d = drizzle(pool, { schema }) as unknown as Db<S>;
    d.$raw = async (q) => (await pool.query(q)).rows;
    return d;
  }
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dataDir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const { unaccent } = await import("@electric-sql/pglite/contrib/unaccent");
  const { drizzle } = await import("drizzle-orm/pglite");
  const client = new PGlite(dataDir, { extensions: { pg_trgm, unaccent } });
  await client.waitReady;
  const d = drizzle(client, { schema }) as unknown as Db<S>;
  d.$raw = async (q) => (await client.query(q)).rows as unknown[] as never[];
  return d;
}
