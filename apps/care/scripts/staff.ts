/**
 * Staff account management (D51).
 *
 * Staff sign in with a password only — it is also the identifier — so every
 * account needs its own strong, unique password, and the demo accounts that
 * ship with the repository must never exist in a real deployment.
 *
 * This is the one way to create or change a real account: it generates the
 * password itself (nothing weak or reused can be typed in), prints it exactly
 * once, and stores only the scrypt hash. It never prints a stored hash.
 *
 * Usage (run from apps/care):
 *   npm run staff -w @app/care -- list
 *   npm run staff -w @app/care -- add --email a@b.c --name "Name" --roles ADMIN
 *   npm run staff -w @app/care -- password --email a@b.c
 *   npm run staff -w @app/care -- deactivate --email a@b.c
 *   npm run staff -w @app/care -- activate --email a@b.c
 *   npm run staff -w @app/care -- delete --email a@b.c
 *   npm run staff -w @app/care -- purge-demo
 *
 * It acts on whatever `CARE_DATABASE_URL` points at, so check `list` first.
 */
import { existsSync } from "node:fs";
import { randomInt } from "node:crypto";

// Root .env (see .env.example), if present.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");

import { and, eq, inArray, sql } from "drizzle-orm";
import { openDatabase } from "../src/db/open";
import * as schema from "../src/db/schema";
import { hashPassword } from "../src/server/crypto";

const ROLES = ["ADMIN", "PHARMACIST", "PTA", "LOGISTICS", "CONTENT", "SUPPORT"] as const;
type Role = (typeof ROLES)[number];

/** Accounts from `dev-accounts.ts`: their passwords are public, so they are demo-only. */
const DEMO_EMAIL = "%@team.example.test";

const args = process.argv.slice(2);
const command = args[0] ?? "";
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/**
 * 20 characters from an unambiguous alphabet (no O/0, l/1), in groups of four.
 * ~115 bits of entropy, still typable from a note when a password manager is
 * not at hand.
 */
function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const chars = Array.from({ length: 20 }, () => alphabet[randomInt(alphabet.length)]!);
  return [0, 4, 8, 12, 16].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

function parseRoles(raw: string | undefined): Role[] {
  const list = (raw ?? "")
    .split(/[,\s]+/)
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);
  const bad = list.filter((r) => !ROLES.includes(r as Role));
  if (!list.length) throw new Error(`--roles is required, one or more of: ${ROLES.join(", ")}`);
  if (bad.length) throw new Error(`unknown role(s): ${bad.join(", ")}. Allowed: ${ROLES.join(", ")}`);
  return [...new Set(list)] as Role[];
}

const d = await openDatabase(schema, process.env.CARE_DATABASE_URL, ".data/care-db");
const where = process.env.CARE_DATABASE_URL ? new URL(process.env.CARE_DATABASE_URL).host : ".data/care-db (local)";

async function list() {
  const rows = await d.select({ email: schema.staff.email, name: schema.staff.name, roles: schema.staff.roles, active: schema.staff.active, createdAt: schema.staff.createdAt }).from(schema.staff);
  console.table(
    rows
      .sort((a, b) => a.email.localeCompare(b.email))
      .map((r) => ({ email: r.email, name: r.name, roles: (r.roles as Role[]).join(", "), active: r.active, demo: r.email.endsWith("@team.example.test"), created: r.createdAt.toISOString().slice(0, 10) })),
  );
}

async function byEmail(email: string) {
  const [row] = await d.select().from(schema.staff).where(eq(schema.staff.email, email));
  if (!row) throw new Error(`no account with the e-mail ${email}`);
  return row;
}

/** An account change must never leave the back office without an administrator. */
async function assertAdminRemains(exceptIds: string[]) {
  const rows = await d.select({ id: schema.staff.id, roles: schema.staff.roles }).from(schema.staff).where(eq(schema.staff.active, true));
  const left = rows.filter((r) => !exceptIds.includes(r.id) && (r.roles as Role[]).includes("ADMIN"));
  if (left.length === 0) throw new Error("refused: this would leave no active ADMIN account. Create the new administrator first.");
}

async function dropSessions(ids: string[]) {
  if (!ids.length) return 0;
  const res = await d.delete(schema.sessions).where(and(eq(schema.sessions.subjectType, "staff"), inArray(schema.sessions.subjectId, ids)));
  return (res as { rowCount?: number }).rowCount ?? 0;
}

function announce(email: string, password: string) {
  console.log("");
  console.log(`  account:  ${email}`);
  console.log(`  password: ${password}`);
  console.log("");
  console.log("  Shown once. Staff sign in at /team/anmelden with the password alone.");
  console.log("  Put it in a password manager; it cannot be read back from the database.");
}

try {
  console.log(`care database: ${where}`);
  switch (command) {
    case "list":
      await list();
      break;

    case "add": {
      const email = flag("email");
      const name = flag("name");
      if (!email || !name) throw new Error("--email and --name are required");
      const roles = parseRoles(flag("roles"));
      const password = generatePassword();
      await d.insert(schema.staff).values({ email, name, roles, passwordHash: await hashPassword(password) });
      console.log(`created ${email} with role(s) ${roles.join(", ")}`);
      announce(email, password);
      break;
    }

    case "password": {
      const email = flag("email");
      if (!email) throw new Error("--email is required");
      const row = await byEmail(email);
      const password = generatePassword();
      await d.update(schema.staff).set({ passwordHash: await hashPassword(password) }).where(eq(schema.staff.id, row.id));
      // Every open session of that account ends: a changed password means the old one is out of use.
      console.log(`new password set for ${email}; sessions ended: ${await dropSessions([row.id])}`);
      announce(email, password);
      break;
    }

    case "deactivate": {
      const email = flag("email");
      if (!email) throw new Error("--email is required");
      const row = await byEmail(email);
      await assertAdminRemains([row.id]);
      await d.update(schema.staff).set({ active: false }).where(eq(schema.staff.id, row.id));
      console.log(`deactivated ${email}; sessions ended: ${await dropSessions([row.id])}`);
      break;
    }

    case "activate": {
      const email = flag("email");
      if (!email) throw new Error("--email is required");
      const row = await byEmail(email);
      await d.update(schema.staff).set({ active: true }).where(eq(schema.staff.id, row.id));
      console.log(`activated ${email}`);
      break;
    }

    case "delete": {
      const email = flag("email");
      if (!email) throw new Error("--email is required");
      const row = await byEmail(email);
      await assertAdminRemains([row.id]);
      const ended = await dropSessions([row.id]);
      await d.delete(schema.staff).where(eq(schema.staff.id, row.id));
      // The audit trail keeps the account's id as plain text, so its history stays readable.
      console.log(`deleted ${email}; sessions ended: ${ended}`);
      break;
    }

    case "purge-demo": {
      const rows = await d.select({ id: schema.staff.id, email: schema.staff.email }).from(schema.staff).where(sql`${schema.staff.email} like ${DEMO_EMAIL}`);
      if (!rows.length) {
        console.log("no demo accounts found");
        break;
      }
      await assertAdminRemains(rows.map((r) => r.id));
      const ended = await dropSessions(rows.map((r) => r.id));
      await d.delete(schema.staff).where(
        inArray(
          schema.staff.id,
          rows.map((r) => r.id),
        ),
      );
      console.log(`deleted ${rows.length} demo account(s): ${rows.map((r) => r.email).join(", ")}`);
      console.log(`sessions ended: ${ended}`);
      break;
    }

    default:
      console.error("commands: list | add | password | deactivate | activate | delete | purge-demo (see the comment at the top of this file)");
      process.exitCode = 2;
  }
} catch (e) {
  console.error(`staff: ${(e as Error).message}`);
  process.exitCode = 1;
}
