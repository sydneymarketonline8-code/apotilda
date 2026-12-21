"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { audit } from "./audit";
import { destroySession, requireCustomer } from "./auth";
import { encrypt } from "./crypto";
import { OrderError, transition } from "./orders";

const s = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").trim().slice(0, max);

export async function addAddress(fd: FormData) {
  const c = await requireCustomer("/konto/adressen");
  const zip = s(fd.get("zip"), 5);
  if (!/^\d{5}$/.test(zip)) return;
  await (await db()).insert(schema.addresses).values({ customerId: c.id, name: s(fd.get("name"), 120), street: s(fd.get("street"), 120), zip, city: s(fd.get("city"), 80) });
  revalidatePath("/konto/adressen");
}

export async function savePhone(fd: FormData) {
  const c = await requireCustomer("/konto");
  await (await db()).update(schema.customers).set({ phone: s(fd.get("phone"), 40) || null }).where(eq(schema.customers.id, c.id));
  revalidatePath("/konto");
}

export async function sendMessage(fd: FormData) {
  const c = await requireCustomer("/konto/nachrichten");
  const body = s(fd.get("body"), 2000);
  if (!body) return;
  await (await db()).insert(schema.messages).values({ customerId: c.id, direction: "from_customer", bodyEnc: encrypt(body) });
  await audit("CUSTOMER", c.id, "message.send", `customer:${c.id}`);
  revalidatePath("/konto/nachrichten");
}

export async function cancelOrder(fd: FormData) {
  const c = await requireCustomer("/konto/bestellungen");
  const id = s(fd.get("id"), 40);
  const [o] = await (await db()).select().from(schema.orders).where(and(eq(schema.orders.id, id), eq(schema.orders.customerId, c.id)));
  if (!o) return;
  try {
    await transition(o.id, "storniert", "CUSTOMER", c.id, { note: "Storno durch Kundin/Kunden" });
  } catch (e) {
    if (!(e instanceof OrderError)) throw e;
  }
  revalidatePath(`/konto/bestellungen/${o.id}`);
}

export async function answerQuery(fd: FormData) {
  const c = await requireCustomer("/konto/bestellungen");
  const id = s(fd.get("id"), 40);
  const [o] = await (await db()).select().from(schema.orders).where(and(eq(schema.orders.id, id), eq(schema.orders.customerId, c.id)));
  if (!o || o.status !== "rueckfrage") return;
  const body = s(fd.get("body"), 2000);
  await (await db()).insert(schema.messages).values({ customerId: c.id, orderId: o.id, direction: "from_customer", bodyEnc: encrypt(body) });
  await transition(o.id, "eingereicht", "CUSTOMER", c.id, { note: "Reply to query" });
  revalidatePath("/konto/bestellungen");
}

export async function requestDeletion() {
  const c = await requireCustomer("/konto/datenschutz");
  const d = await db();
  await d.insert(schema.dataRequests).values({ customerId: c.id, kind: "deletion" });
  await d.update(schema.customers).set({ deletionRequestedAt: new Date() }).where(eq(schema.customers.id, c.id));
  await audit("CUSTOMER", c.id, "privacy.deletion_request", `customer:${c.id}`);
  revalidatePath("/konto/datenschutz");
}

export async function logout() {
  await destroySession("customer");
  redirect("/");
}
