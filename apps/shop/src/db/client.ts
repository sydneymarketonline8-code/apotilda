import "server-only";
import { openDatabase, type Db } from "./open";
import * as schema from "./schema";

const g = globalThis as unknown as { __shopDb?: Promise<Db<typeof schema>> };

/** Lazily opened singleton (survives hot reloads in development). */
export function db(): Promise<Db<typeof schema>> {
  g.__shopDb ??= openDatabase(schema, process.env.SHOP_DATABASE_URL, ".data/shop-db");
  return g.__shopDb;
}

export { schema };
