import { NextResponse } from "next/server";
import { destroySession } from "@/server/auth";
import { assertSameOrigin } from "@/server/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (csrf) return csrf;
  await destroySession("staff");
  return NextResponse.redirect(new URL("/team/anmelden", req.headers.get("origin") ?? req.url), 303);
}
