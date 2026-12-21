import { NextResponse } from "next/server";
import { getChromeData } from "@/server/chrome";
import { assertInternal } from "@/server/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = assertInternal(req);
  if (denied) return denied;
  return NextResponse.json(await getChromeData());
}
