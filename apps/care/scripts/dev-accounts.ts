/**
 * Development and test accounts. These exist only in the local demo database
 * created by `npm run setup`; the seed refuses to run with NODE_ENV=production.
 * Staff sign in with the password alone, so each staff password must stay unique.
 */
export const DEV_STAFF = [
  { email: "leitung@team.example.test", name: "Demo Leitung", roles: ["PHARMACIST"], password: "Team-Demo-Pharm-2026" },
  { email: "leitung2@team.example.test", name: "Demo Leitung Zwei", roles: ["PHARMACIST"], password: "Team-Demo-Pharm2-2026" },
  { email: "pta@team.example.test", name: "Demo PTA", roles: ["PTA"], password: "Team-Demo-Pta-2026" },
  { email: "logistik@team.example.test", name: "Demo Logistik", roles: ["LOGISTICS"], password: "Team-Demo-Log-2026" },
  { email: "inhalte@team.example.test", name: "Demo Redaktion", roles: ["CONTENT"], password: "Team-Demo-Cms-2026" },
  { email: "service@team.example.test", name: "Demo Kundenservice", roles: ["SUPPORT"], password: "Team-Demo-Sup-2026" },
  { email: "admin@team.example.test", name: "Demo Administration", roles: ["ADMIN"], password: "Team-Demo-Adm-2026" },
] as const;

export const DEV_CUSTOMERS = [
  { key: "A", email: "kundin.a@example.test", firstName: "Anna", lastName: "Demo", password: "Kunde-Demo-A-2026" },
  { key: "B", email: "kunde.b@example.test", firstName: "Bernd", lastName: "Beispiel", password: "Kunde-Demo-B-2026" },
] as const;

/** Seeded demo orders (refs are stable for the end-to-end tests). */
export const SEED_ORDERS = {
  reviewA: "B-DEMO-1001", // customer A, waiting for confirmation – used for the release test
  blockedPaid: "B-DEMO-1002", // customer B, paid, cold chain – must not ship by a warm method
  reviewB: "B-DEMO-1003", // customer B, waiting for confirmation – customer A must not see it
  blockedReview: "B-DEMO-1004", // customer A, query open
} as const;
