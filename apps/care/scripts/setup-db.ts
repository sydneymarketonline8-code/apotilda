/**
 * Creates (or resets with --reset) the care database, runs migrations and seeds
 * demo staff, customers and orders. Never runs in production.
 * Usage: npm run db:setup -w @app/care [-- --reset]
 */
import { existsSync, rmSync } from "node:fs";

// Root .env (see .env.example), if present.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");
import path from "node:path";
import { openDatabase } from "../src/db/open";
import * as schema from "../src/db/schema";
import { hashPassword } from "../src/server/crypto";
import { seedDemoOrders } from "../src/server/seed-orders";
import { DEV_CUSTOMERS, DEV_STAFF } from "./dev-accounts";

if (process.env.NODE_ENV === "production") {
  console.error("care: the demo seed must not run in production. Run migrations only (see DEPLOYMENT.md).");
  process.exit(1);
}

const dataDir = ".data/care-db";
const url = process.env.CARE_DATABASE_URL;
type D = Awaited<ReturnType<typeof openDatabase<typeof schema>>>;

async function migrateDb(d: D) {
  const folder = path.resolve("drizzle");
  if (url && /^postgres/.test(url)) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(d as never, { migrationsFolder: folder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(d as never, { migrationsFolder: folder });
  }
}


async function seed(d: D) {
  for (const s of DEV_STAFF) {
    await d.insert(schema.staff).values({ email: s.email, name: s.name, roles: [...s.roles], passwordHash: await hashPassword(s.password) });
  }
  for (const c of DEV_CUSTOMERS) {
    const [row] = await d
      .insert(schema.customers)
      .values({ email: c.email, firstName: c.firstName, lastName: c.lastName, passwordHash: await hashPassword(c.password), emailVerifiedAt: new Date(), phone: "030 1234567" })
      .returning();
    await d.insert(schema.addresses).values({ customerId: row!.id, name: `${c.firstName} ${c.lastName}`, street: "1 Example Street", zip: "10115", city: "Berlin" });
  }

  await seedDemoOrders(d);
}

async function main() {
  const reset = process.argv.includes("--reset");
  if (!url && reset && existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true });
  const d = await openDatabase(schema, url, dataDir);
  await migrateDb(d);
  const [{ n }] = (await d.$raw("select count(*)::int as n from staff")) as [{ n: number }];
  if (n === 0) {
    await seed(d);
    console.log("care: seeded demo staff, customers and orders (see scripts/dev-accounts.ts)");
  } else console.log("care: data present, seed skipped (use --reset to recreate)");
  console.log("care: database ready");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
