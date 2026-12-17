import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { audit, LedgerError } from "@/lib/ledger";

// Coordonnées pédagogiques de l'organisation (utilisées sur les fiches PDF).
export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  if (ctx.role !== "ADMIN" && ctx.role !== "TRAINER") throw new LedgerError("Réservé aux formateurs et administrateurs.");
  const b = z.object({ filiere: z.string().trim().max(80), efp: z.string().trim().max(120), annee: z.string().trim().max(20) }).parse(await req.json());
  await prisma.organization.update({ where: { id: ctx.orgId }, data: { settings: JSON.stringify({ ...ctx.settings, ...b }) } });
  await audit(prisma, ctx, "SETTINGS_UPDATED", "Organization", ctx.orgId, b);
  return { ok: true };
});
