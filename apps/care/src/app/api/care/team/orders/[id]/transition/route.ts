import { NextResponse } from "next/server";
import { z } from "zod";
import { orderStates, type StaffRole } from "@pharmacy/core";
import { currentStaff } from "@/server/auth";
import { OrderError, transition } from "@/server/orders";
import { assertSameOrigin, jsonError, readBody } from "@/server/security";

/**
 * Status change by staff, acting in one of the user's own roles. The state
 * machine, re-authentication and dispatch rules decide.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  const s = await currentStaff();
  if (!s) return jsonError(401, "Not signed in.");
  const p = z.object({ to: z.enum(orderStates), note: z.string().max(1000).optional(), role: z.string().optional() }).safeParse(await readBody(req));
  if (!p.success) return jsonError(422, "Invalid status.");
  const { id } = await params;
  const roles = s.roles as StaffRole[];
  // A role that is not assigned to this user is refused outright (no silent fallback).
  if (p.data.role && !roles.includes(p.data.role as StaffRole)) return jsonError(403, "That role is not assigned to you.", "forbidden_role");
  const role = (p.data.role ?? roles[0]) as StaffRole;
  try {
    await transition(id, p.data.to, role, s.id, { note: p.data.note, reauthAt: s.session.reauthAt });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof OrderError) return jsonError(e.status, e.message, e.code);
    throw e;
  }
}
