import { z } from "zod";
import { randomUUID } from "node:crypto";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { audit, LedgerError } from "@/lib/ledger";
import { CHAPTERS, generateExercise } from "@/lib/exercises";

export const POST = (req: Request) => handle(async () => {
  const ctx = await apiCtx();
  const b = z.object({ level: z.number().int().min(1).max(3), chapters: z.array(z.enum(CHAPTERS)).min(1), count: z.number().int().min(1).max(20) }).parse(await req.json());
  const trainer = ctx.role === "ADMIN" || ctx.role === "TRAINER";
  if (!trainer && b.count > 1) throw new LedgerError("Seul un formateur crée une série d'exercices.");
  const seriesId = b.count > 1 ? randomUUID() : null; const out = [];
  for (let i = 0; i < b.count; i++) {
    const g = generateExercise(b.level, b.chapters[i % b.chapters.length], Math.floor(Math.random() * 2 ** 31));
    const e = await prisma.exercise.create({ data: { orgId: ctx.orgId, level: b.level, chapter: g.chapter, title: g.title, statement: g.statement + "\n\nTravail à faire : " + g.questions.join(" "), params: JSON.stringify(g.params), seriesId, createdById: ctx.userId } });
    out.push(e.id);
  }
  await audit(prisma, ctx, "EXERCISES_CREATED", "Exercise", undefined, { count: out.length, seriesId });
  return { ids: out, seriesId };
});
