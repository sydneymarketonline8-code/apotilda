import { expect, test } from "@playwright/test";
import { loginStaff, orderIdByRef, ORIGIN, reauth, SEED_ORDERS } from "./helpers";

/**
 * The pharmaceutical review is gone (D41), so what the back office guards is now plain
 * least privilege: each transition belongs to particular roles, ADMIN inherits none of
 * them, a pharmacist still re-authenticates before confirming, and every change is audited.
 */

test("roles are enforced on confirmation, and the change is audited", async ({ browser }) => {
  const ctx = await browser.newContext();
  const pta = await ctx.newPage();
  await loginStaff(pta, "PTA");
  const id = await orderIdByRef(pta, SEED_ORDERS.reviewA);
  await pta.goto(`/team/vorgang/${id}`);
  await expect(pta.getByTestId("order-status")).toHaveText("Received");

  // A role may never act as another role, whatever the form says.
  const spoof = await pta.request.post(`/api/care/team/orders/${id}/transition`, { headers: ORIGIN, data: { to: "freigegeben", role: "PHARMACIST" } });
  expect(spoof.status()).toBe(403);
  // Nor may it make a transition the machine does not allow at all.
  const skip = await pta.request.post(`/api/care/team/orders/${id}/transition`, { headers: ORIGIN, data: { to: "versendet", role: "PTA" } });
  expect(skip.status()).toBeGreaterThanOrEqual(400);

  // A PTA may confirm an order, and that is offered in the UI.
  await expect(pta.getByTestId("to-freigegeben-PTA")).toHaveCount(1);
  await pta.getByTestId("to-freigegeben-PTA").click();
  await expect(pta.getByTestId("order-status")).toHaveText(/Confirmed|Paid/);
  await ctx.close();

  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await loginStaff(admin, "ADMIN");
  // ADMIN administers; it does not move orders.
  const asAdmin = await admin.request.post(`/api/care/team/orders/${id}/transition`, { headers: ORIGIN, data: { to: "bezahlt", role: "ADMIN" } });
  expect(asAdmin.status()).toBe(403);

  await admin.goto("/team/audit?aktion=order.transition");
  const rows = admin.getByTestId("audit-rows");
  await expect(rows).toContainText(`order:${id}`);
  await expect(rows).toContainText("freigegeben");
  await expect(admin.getByTestId("audit-chain")).toHaveText("Hash chain intact");
  await adminCtx.close();
});

test("a pharmacist must re-authenticate before confirming an order", async ({ browser }) => {
  const ctx = await browser.newContext();
  const ph = await ctx.newPage();
  await loginStaff(ph, "PHARMACIST");
  const id = await orderIdByRef(ph, SEED_ORDERS.reviewB);
  const noReauth = await ph.request.post(`/api/care/team/orders/${id}/transition`, { headers: ORIGIN, data: { to: "freigegeben", role: "PHARMACIST" } });
  expect(noReauth.status()).toBe(401);
  await reauth(ph, "PHARMACIST");
  const ok = await ph.request.post(`/api/care/team/orders/${id}/transition`, { headers: ORIGIN, data: { to: "freigegeben", role: "PHARMACIST" } });
  expect(ok.status(), await ok.text()).toBe(200);
  await ctx.close();
});

test("an order held for suspected misuse is not dispatched by any role", async ({ browser }) => {
  test.setTimeout(600_000); // several roles, every transition, each over the dev proxy
  const phCtx = await browser.newContext();
  const ph = await phCtx.newPage();
  await loginStaff(ph, "PHARMACIST");
  const paidId = await orderIdByRef(ph, SEED_ORDERS.blockedPaid);
  await ph.goto(`/team/vorgang/${paidId}`);
  await ph.getByLabel("Reason for the misuse suspicion").fill("E2E: Testsperre");
  await ph.getByRole("button", { name: "Suspected misuse – hold the order" }).click();
  await expect(ph.getByTestId("team-message")).toContainText("held");
  await expect(ph.getByTestId("dispatch-blockers")).toContainText("misuse");
  await phCtx.close();

  for (const role of ["PHARMACIST", "PTA", "LOGISTICS", "ADMIN", "SUPPORT"] as const) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await loginStaff(page, role);
    if (role === "PHARMACIST") await reauth(page, role);
    for (const to of ["verpackt", "versendet"]) {
      for (const asRole of ["PHARMACIST", "PTA", "LOGISTICS", "ADMIN"]) {
        const r = await page.request.post(`/api/care/team/orders/${paidId}/transition`, { headers: ORIGIN, data: { to, role: asRole } });
        expect(r.status(), `${role} as ${asRole} → ${to}`).toBeGreaterThanOrEqual(400);
      }
    }
    await ctx.close();
  }

  const checkCtx = await browser.newContext();
  const check = await checkCtx.newPage();
  await loginStaff(check, "PTA");
  await check.goto(`/team/vorgang/${paidId}`);
  await expect(check.getByTestId("order-status")).toHaveText("Paid");
  await checkCtx.close();
});
