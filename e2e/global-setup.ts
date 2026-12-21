import { request } from "@playwright/test";
import { BASE, ORIGIN } from "./helpers";

/** Restores the seeded demo orders (development servers only). */
export default async function globalSetup() {
  const ctx = await request.newContext({ baseURL: BASE });
  for (let i = 0; i < 3; i++) {
    const r = await ctx.post("/api/care/dev/reset-seed", { headers: ORIGIN, timeout: 180_000 });
    if (r.ok()) break;
    if (i === 2) throw new Error(`reset-seed failed: ${r.status()} ${await r.text()}`);
  }
  await ctx.dispose();
}
