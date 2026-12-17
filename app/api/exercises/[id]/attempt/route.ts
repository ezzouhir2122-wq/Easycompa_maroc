import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { LedgerError } from "@/lib/ledger";
import { grade } from "@/lib/exercises";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const ctx = await apiCtx(); const { id } = await params;
  const b = z.object({ answer: z.array(z.object({ account: z.string().max(10), debit: z.string().max(20), credit: z.string().max(20) })).min(1).max(12) }).parse(await req.json());
  const ex = await prisma.exercise.findFirst({ where: { id, orgId: ctx.orgId } });
  if (!ex) throw new LedgerError("Exercice introuvable.");
  const fb = grade(JSON.parse(ex.params), b.answer); // la correction n'est renvoyée qu'après la réponse
  await prisma.exerciseAttempt.create({ data: { exerciseId: id, userId: ctx.userId, answer: JSON.stringify(b.answer), score: fb.score, feedback: JSON.stringify({ lines: fb.lines.map((l) => ({ ok: l.ok, message: l.message })), extra: fb.extra }) } });
  return fb;
});
