import Shell from "@/components/Shell";
import Exercises from "@/components/Exercises";
import { requireCtx } from "@/lib/session";
import { prisma } from "@/lib/db";
import { CHAPTER_LABEL } from "@/lib/exercises";
import { OPS } from "@/lib/engine/ops";

export default async function Page() {
  const ctx = await requireCtx(); const trainer = ctx.role === "ADMIN" || ctx.role === "TRAINER";
  const list = await prisma.exercise.findMany({ where: { orgId: ctx.orgId }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, title: true, level: true, chapter: true, statement: true, seriesId: true, attempts: { where: { userId: ctx.userId }, select: { score: true } } } });
  const accNums = [...new Set(OPS.flatMap((o) => o.accounts))].sort();
  const accs = await prisma.account.findMany({ where: { number: { in: accNums } }, orderBy: { number: "asc" }, select: { number: true, label: true } });
  const results = trainer ? (await prisma.exerciseAttempt.findMany({ where: { exercise: { orgId: ctx.orgId } }, orderBy: { createdAt: "desc" }, take: 100, include: { user: true, exercise: true } })).map((a) => ({ id: a.id, user: a.user.name, title: a.exercise.title, level: a.exercise.level, score: a.score, date: a.createdAt.toISOString().slice(0, 16).replace("T", " ") })) : [];
  return <Shell ctx={ctx}><Exercises exercises={list.map(({ attempts, ...e }) => ({ ...e, best: attempts.length ? Math.max(...attempts.map((a) => a.score)) : null }))} accounts={accs.map((a) => ({ n: a.number, l: a.label }))} chapters={CHAPTER_LABEL} trainer={trainer} results={results} /></Shell>;
}
