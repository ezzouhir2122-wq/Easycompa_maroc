import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handle } from "@/lib/api";
import { rateLimit } from "@/lib/auth";
import { audit, LedgerError } from "@/lib/ledger";
import { issueAccessCode } from "@/lib/orgs";

// Nouveau code d'accès pour l'espace personnel courant (remplace l'ancien).
export const POST = () => handle(async () => {
  const ctx = await apiCtx();
  if (!ctx.guest) throw new LedgerError("Réservé aux espaces personnels de stagiaire.");
  if (!rateLimit("guestcode:" + ctx.userId, 5)) return NextResponse.json({ error: "Trop de demandes, réessayez dans une heure." }, { status: 429 });
  const code = await prisma.$transaction(async (tx) => {
    const c = await issueAccessCode(tx, ctx.userId);
    await audit(tx, ctx, "ACCESS_CODE_ISSUED", "User", ctx.userId);
    return c;
  });
  return { code };
});
