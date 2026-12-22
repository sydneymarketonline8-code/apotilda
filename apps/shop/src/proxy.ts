import { NextResponse, type NextRequest } from "next/server";
import { gateAccepts, gateChallengeHeaders, gateExempt, GATE_MESSAGE, gatePassword } from "@pharmacy/core/access-gate";

/**
 * Every request passes the access gate first (D56). Unset `SITE_PASSWORD`, and
 * this is a no-op; set it, and the deployment answers nothing but a 401
 * challenge until the password is given.
 */
export default function proxy(req: NextRequest) {
  const expected = gatePassword(process.env);
  if (!expected || gateExempt(req.nextUrl.pathname)) return NextResponse.next();
  if (gateAccepts(req.headers.get("authorization"), expected)) return NextResponse.next();
  return new NextResponse(GATE_MESSAGE, { status: 401, headers: gateChallengeHeaders() });
}

export const config = { matcher: "/:path*" };
