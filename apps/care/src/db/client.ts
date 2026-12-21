import "server-only";
import { openDatabase, type Db } from "./open";
import * as schema from "./schema";

const g = globalThis as unknown as { __careDb?: Promise<Db<typeof schema>> };

export function db(): Promise<Db<typeof schema>> {
  g.__careDb ??= openDatabase(schema, process.env.CARE_DATABASE_URL, ".data/care-db");
  return g.__careDb;
}
export { schema };
