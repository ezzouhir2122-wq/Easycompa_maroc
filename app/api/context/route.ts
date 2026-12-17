import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handle } from "@/lib/api";

export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ orgId: z.string().optional(), fiscalYearId: z.string().optional() }).parse(await req.json());
  const res = NextResponse.json({ ok: true });
  if (b.orgId) { // l'utilisateur doit être membre
    if (!(await prisma.membership.findFirst({ where: { userId: ctx.userId, orgId: b.orgId } }))) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    res.cookies.set("ec_org", b.orgId, { path: "/", httpOnly: true, sameSite: "lax" }); res.cookies.delete("ec_fy");
  }
  if (b.fiscalYearId && (await prisma.fiscalYear.findFirst({ where: { id: b.fiscalYearId, orgId: b.orgId ?? ctx.orgId } }))) res.cookies.set("ec_fy", b.fiscalYearId, { path: "/", httpOnly: true, sameSite: "lax" });
  return res;
});
